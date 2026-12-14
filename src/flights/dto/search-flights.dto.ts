import { IsDateString, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class SearchFlightsDto {
  @IsString()
  @Length(3, 3)
  origin!: string;

  @IsString()
  @Length(3, 3)
  destination!: string;

  @IsDateString()
  departureDate!: string;

  @IsOptional()
  @IsDateString()
  returnDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9)
  passengers = 1;
}
