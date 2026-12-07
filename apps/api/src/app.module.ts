import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env';
import { AuthModule } from './modules/auth/auth.module';
import { CajaModule } from './modules/caja/caja.module';
import { CatalogoModule } from './modules/catalogo/catalogo.module';
import { FotosModule } from './modules/fotos/fotos.module';
import { CategoriasModule } from './modules/categorias/categorias.module';
import { HealthModule } from './modules/health/health.module';
import { NegociosModule } from './modules/negocios/negocios.module';
import { ProductosModule } from './modules/productos/productos.module';
import { ClientesModule } from './modules/clientes/clientes.module';
import { FiadoModule } from './modules/fiado/fiado.module';
import { GastosModule } from './modules/gastos/gastos.module';
import { ReportesModule } from './modules/reportes/reportes.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { VendedoresModule } from './modules/vendedores/vendedores.module';
import { VentasModule } from './modules/ventas/ventas.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    PrismaModule,
    // AuthModule registra los guards globales: toda ruta exige sesión salvo las @Publico().
    AuthModule,
    HealthModule,
    NegociosModule,
    UsuariosModule,
    VendedoresModule,
    CategoriasModule,
    ProductosModule,
    VentasModule,
    ClientesModule,
    FiadoModule,
    GastosModule,
    CajaModule,
    ReportesModule,
    FotosModule,
    CatalogoModule,
  ],
})
export class AppModule {}
