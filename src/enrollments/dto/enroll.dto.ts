import { IsInt } from 'class-validator';

export class EnrollDto {
  @IsInt()
  studentId!: number;

  @IsInt()
  courseId!: number;
}


