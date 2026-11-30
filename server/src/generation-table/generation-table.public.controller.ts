import { Controller, Get, Query } from '@nestjs/common';
import { GenerationTableService } from './generation-table.service';
import { Public } from '../common/decorators/public.decorator';

/**
 * 字辈表公开查询端点（无需登录）
 * - GET /generation-table/public-list?surname=李&keyword=国&page=1&pageSize=20
 * - GET /generation-table/public-by-surname?surname=李
 * - GET /generation-table/public-stats
 */
@Public()
@Controller('generation-table')
export class GenerationTablePublicController {
  constructor(private readonly service: GenerationTableService) {}

  @Get('public-list')
  async publicList(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('keyword') keyword?: string,
    @Query('surname') surname?: string
  ) {
    return this.service.publicList({
      page: Number(page),
      pageSize: Number(pageSize),
      keyword,
      surname
    });
  }

  @Get('public-by-surname')
  async bySurname(@Query('surname') surname: string) {
    return this.service.publicBySurname(surname);
  }

  @Get('public-stats')
  async publicStats() {
    return this.service.publicStats();
  }
}
