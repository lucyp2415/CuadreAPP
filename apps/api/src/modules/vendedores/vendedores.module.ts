import { Module } from '@nestjs/common';
import { ComisionesController } from './comisiones.controller';
import { VendedoresController } from './vendedores.controller';
import { VendedoresService } from './vendedores.service';

@Module({
  controllers: [VendedoresController, ComisionesController],
  exports: [VendedoresService],
  providers: [VendedoresService],
})
export class VendedoresModule {}
