import { Module } from '@nestjs/common';
import { GenerationTableController } from './generation-table.controller';
import { GenerationTablePublicController } from './generation-table.public.controller';
import { GenerationTableService } from './generation-table.service';

@Module({
  controllers: [GenerationTableController, GenerationTablePublicController],
  providers: [GenerationTableService]
})
export class GenerationTableModule {}
