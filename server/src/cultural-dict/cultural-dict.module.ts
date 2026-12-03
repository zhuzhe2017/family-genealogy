import { Module } from '@nestjs/common';
import { CulturalDictService } from './cultural-dict.service';
import { CulturalDictController } from './cultural-dict.controller';
import { CulturalDictAdminService } from './cultural-dict.admin.service';
import { CulturalDictAdminController } from './cultural-dict.admin.controller';

/** 文化字典模块（识典古籍对标 · 阶段 1 补充） */
@Module({
  controllers: [CulturalDictController, CulturalDictAdminController],
  providers: [CulturalDictService, CulturalDictAdminService],
  exports: [CulturalDictService]
})
export class CulturalDictModule {}
