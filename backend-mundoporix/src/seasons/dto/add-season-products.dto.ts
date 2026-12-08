import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';

export class AddSeasonProductsDto {
  @IsArray({ message: 'productIds debe ser un arreglo' })
  @ArrayMinSize(1, { message: 'Debe incluir al menos un producto' })
  @ArrayMaxSize(100, { message: 'No se pueden incluir más de 100 productos' })
  @IsString({ each: true, message: 'Cada productId debe ser un texto' })
  @MaxLength(64, {
    each: true,
    message: 'Cada productId no puede exceder 64 caracteres',
  })
  productIds: string[];
}
