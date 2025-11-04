import { IsInt } from 'class-validator';

export class CompleteDto {
  @IsInt()
  enrollmentId!: number;
}


