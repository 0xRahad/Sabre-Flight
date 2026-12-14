import { IsString, IsNotEmpty } from 'class-validator';

export class RepriceFlightDto {
  @IsString()
  @IsNotEmpty()
  searchId!: string;

  @IsString()
  @IsNotEmpty()
  offerToken!: string;
}
