import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';

export class BookingPassengerDto {
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsOptional()
  @IsIn(['ADT', 'CNN', 'INF'])
  type: 'ADT' | 'CNN' | 'INF' = 'ADT';

  @IsDateString()
  dateOfBirth!: string;

  @IsIn(['M', 'F'])
  gender!: 'M' | 'F';

  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  phone!: string;

  @IsOptional()
  @IsString()
  passportNumber?: string;

  @IsOptional()
  @IsDateString()
  passportExpiry?: string;

  @IsOptional()
  @IsString()
  @Length(2, 2)
  nationality?: string;
}

export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  searchId!: string;

  @IsString()
  @IsNotEmpty()
  offerToken!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BookingPassengerDto)
  passengers!: BookingPassengerDto[];
}
