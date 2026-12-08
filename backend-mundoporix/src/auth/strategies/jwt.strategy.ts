import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UsersService } from '../../users/users.service';
import { $Enums } from '../../generated/prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  fullName: string;
  roleName: $Enums.RoleName;
  type: 'access';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload.sub || payload.type !== 'access') {
      throw new UnauthorizedException('Token no válido');
    }

    const user = await this.usersService.findAuthUserById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuario no activo');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roleName: user.role.name,
    };
  }
}
