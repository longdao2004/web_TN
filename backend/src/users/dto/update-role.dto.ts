import { IsEnum, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../auth/role.enum';

export class UpdateRoleDto {
  @ApiProperty({ enum: Role, example: Role.SELLER })
  @IsEnum(Role, { message: 'Vai trò người dùng không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn vai trò người dùng' })
  role: Role;
}
