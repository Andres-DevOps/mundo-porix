import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { $Enums } from '../../generated/prisma/client';

export class CreateUserDto {
  @IsEmail({}, { message: 'El email no es válido' })
  email: string;

  @IsString({ message: 'El nombre completo es requerido' })
  @IsNotEmpty({ message: 'El nombre completo no puede estar vacío' })
  @MaxLength(150, { message: 'El nombre no puede exceder 150 caracteres' })
  fullName: string;

  @IsOptional()
  @IsString()
  @MaxLength(30, { message: 'El teléfono no puede exceder 30 caracteres' })
  phone?: string;

  @IsString({ message: 'La contraseña es requerida' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, {
    message: 'La contraseña no puede exceder 72 caracteres',
  })
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      'La contraseña debe incluir al menos una mayúscula, una minúscula y un número',
  })
  password: string;

  @IsOptional()
  @IsEnum($Enums.RoleName, { message: 'El rol no es válido' })
  role?: $Enums.RoleName;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
