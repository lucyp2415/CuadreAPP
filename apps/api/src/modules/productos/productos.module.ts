import { Module } from '@nestjs/common';
import { CategoriasModule } from '../categorias/categorias.module';
import { FotosModule } from '../fotos/fotos.module';
import { ProductosController } from './productos.controller';
import { ProductosService } from './productos.service';

@Module({
  imports: [CategoriasModule, FotosModule],
  controllers: [ProductosController],
  providers: [ProductosService],
})
export class ProductosModule {}
