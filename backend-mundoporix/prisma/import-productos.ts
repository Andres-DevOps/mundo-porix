/**
 * Importa prisma/data/productos.csv (marcas, productos e inventario).
 *
 *   npx tsx prisma/import-productos.ts           → simulación, no escribe nada
 *   npx tsx prisma/import-productos.ts --apply   → escribe en DATABASE_URL
 *   Añade --mostrar-sin-precio para publicar también los que no tienen precio
 *   (la tienda los muestra como "Precio a consultar" y no deja cotizarlos).
 *
 * - Sin esa opción, un producto nuevo sin precio o con algo en "por_revisar"
 *   se crea oculto. El importador nunca oculta uno que ya esté visible.
 * - Se puede repetir: un producto que ya tiene precio en la base no se toca,
 *   para no pisar los cambios hechos desde el panel.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { slugify } from '../src/common/utils/slugify';

const COLUMNS = [
  'slug',
  'nombre',
  'marca',
  'categoria',
  'precio',
  'stock',
  'imagen',
  'por_revisar',
] as const;
type Row = Record<(typeof COLUMNS)[number], string>;

/** CSV con comillas; acepta "," o ";" (Excel en español guarda con ";"). */
function parseCsv(text: string): Row[] {
  const src = text.replace(/^\uFEFF/, '');
  const delimiter = src.split('\n', 1)[0].includes(';') ? ';' : ',';
  const lines: string[][] = [];
  let line: string[] = [];
  let cell = '';
  let quoted = false;
  const endLine = () => {
    line.push(cell.trim());
    if (line.some(Boolean)) lines.push(line);
    line = [];
    cell = '';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      line.push(cell.trim());
      cell = '';
    } else if (c === '\n') endLine();
    else cell += c;
  }
  endLine();

  const [header, ...body] = lines;
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`Faltan columnas: ${missing.join(', ')}`);
  return body.map(
    (cells) =>
      Object.fromEntries(
        COLUMNS.map((c) => [c, cells[header.indexOf(c)] ?? '']),
      ) as Row,
  );
}

/** Solo dígitos: "4.800" es ambiguo (¿4800 o 4,8?), así que se rechaza. */
function integer(value: string, field: string, slug: string): number {
  if (value === '') return 0;
  if (!/^\d+$/.test(value)) {
    throw new Error(
      `${slug}: ${field} "${value}" no es válido; usa solo números, ej. 4800`,
    );
  }
  return Number(value);
}

async function main() {
  const apply = process.argv.includes('--apply');
  const showUnpriced = process.argv.includes('--mostrar-sin-precio');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL');

  const rows = parseCsv(
    readFileSync(join(process.cwd(), 'prisma/data/productos.csv'), 'utf8'),
  ).map((r) => {
    if (!r.slug || !r.nombre || !r.marca || !r.categoria) {
      throw new Error(`Fila incompleta: ${JSON.stringify(r)}`);
    }
    const price = integer(r.precio, 'precio', r.slug);
    return {
      ...r,
      price,
      quantity: integer(r.stock, 'stock', r.slug),
      isActive: showUnpriced || (price > 0 && !r.por_revisar),
    };
  });
  if (new Set(rows.map((r) => r.slug)).size !== rows.length) {
    throw new Error('Hay slugs repetidos en el CSV');
  }

  console.log(`Base de datos: ${new URL(url).host}`);
  const prisma = new PrismaClient({ adapter: new PrismaPg(url) });
  try {
    const existing = new Map(
      (
        await prisma.product.findMany({
          where: { slug: { in: rows.map((r) => r.slug) } },
          select: { slug: true, price: true },
        })
      ).map((p) => [p.slug, Number(p.price)]),
    );
    const pending = rows.filter((r) => !existing.get(r.slug));
    const created = pending.filter((r) => !existing.has(r.slug)).length;
    console.log(
      `Nuevos: ${created} | Por completar: ${pending.length - created} | ` +
        `Ya con precio (no se tocan): ${rows.length - pending.length}`,
    );
    console.log(
      `Se publican: ${pending.filter((r) => r.isActive).length} | ` +
        `sin publicar: ${pending.filter((r) => !r.isActive).length}`,
    );
    if (!apply) {
      console.log(
        'Simulación: no se escribió nada. Usa --apply para importar.',
      );
      return;
    }

    await prisma.$transaction(
      async (tx) => {
        const brands = new Map<string, string>();
        for (const name of new Set(pending.map((r) => r.marca))) {
          const brand = await tx.brand.upsert({
            where: { slug: slugify(name) },
            update: {},
            create: { name, slug: slugify(name) },
          });
          brands.set(name, brand.id);
        }
        const categories = new Map<string, string>();
        for (const name of new Set(pending.map((r) => r.categoria))) {
          const category = await tx.category.upsert({
            where: { slug: slugify(name) },
            update: {},
            create: { name, slug: slugify(name) },
          });
          categories.set(name, category.id);
        }
        // El catálogo ordena por fecha: se conserva el orden del CSV y los
        // productos sin foto quedan detrás de todos los que ya existen.
        const now = Date.now();
        const oldest = await tx.product.aggregate({
          _min: { createdAt: true },
        });
        const last = (oldest._min.createdAt?.getTime() ?? now) - rows.length;
        for (const [i, r] of pending.entries()) {
          const data = {
            name: r.nombre,
            price: r.price,
            imageUrl: r.imagen || null,
            brandId: brands.get(r.marca)!,
            categoryId: categories.get(r.categoria)!,
          };
          const product = await tx.product.upsert({
            where: { slug: r.slug },
            update: r.isActive ? { ...data, isActive: true } : data,
            create: {
              ...data,
              slug: r.slug,
              isActive: r.isActive,
              createdAt: new Date((r.imagen ? now : last) - i),
            },
          });
          await tx.inventory.upsert({
            where: { productId: product.id },
            // Stock vacío en el CSV = no cambiar el que ya exista.
            update: r.stock === '' ? {} : { quantity: r.quantity },
            create: { productId: product.id, quantity: r.quantity },
          });
        }
      },
      { maxWait: 20_000, timeout: 300_000 },
    );
    console.log('Importación completada.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Error al importar:', error);
  process.exit(1);
});
