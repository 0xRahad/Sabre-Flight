import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class RevalidateSegmentDto {
  @IsString()
  @Length(3, 3)
  origin!: string;

  @IsString()
  @Length(3, 3)
  destination!: string;

  @IsString()
  departureDateTime!: string;

  @IsString()
  arrivalDateTime!: string;

  @IsString()
  @Length(2, 3)
  marketingCarrier!: string;

  @IsInt()
  @Min(1)
  flightNumber!: number;

  @IsOptional()
  @IsString()
  @Length(2, 3)
  operatingCarrier?: string;

  @IsOptional()
  @IsString()
  @Length(1, 2)
  bookingCode?: string;
}

export class RevalidateLegDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RevalidateSegmentDto)
  segments!: RevalidateSegmentDto[];
}

export class RevalidateFlightDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RevalidateLegDto)
  legs!: RevalidateLegDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9)
  passengers = 1;
}
