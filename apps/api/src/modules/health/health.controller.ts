import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorDto, HealthResponseDto, type HealthStatus } from './health.dto';
import { HealthService } from './health.service';

@ApiTags('Salud')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Healthcheck para Railway: API viva y base de datos conectada.' })
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({
    type: ApiErrorDto,
    description: 'La base de datos no responde.',
  })
  check(): Promise<HealthStatus> {
    return this.health.check();
  }
}
