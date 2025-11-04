import { IsInt } from 'class-validator';

export class UnenrollDto {
  @IsInt()
  enrollmentId!: number;
}


