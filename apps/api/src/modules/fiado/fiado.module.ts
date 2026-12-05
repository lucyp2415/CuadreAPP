import { Module } from '@nestjs/common';
import { ClientesModule } from '../clientes/clientes.module';
import { FiadoController } from './fiado.controller';
import { FiadoService } from './fiado.service';

@Module({
  imports: [ClientesModule],
  controllers: [FiadoController],
  providers: [FiadoService],
})
export class FiadoModule {}
