import {
  ClassSerializerInterceptor,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { ProductModule } from './products/products.module';
import { UserModule } from './users/users.module';
import { ReviewModule } from './reviews/reviews.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule} from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { UploadsModule } from './uploads/uploads.module';
import { MailModule } from './mails/mail.module';
import { NestModule, MiddlewareConsumer } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerModule,
} from '@nestjs/throttler';
import { dataSourceOptions } from '../db/data-source';
import { AppController } from './app.controller';
import { CategoriesModule as CategoryModule } from './categories/categories.module';
import { WhitelistModule } from './whitelist/whitelist.module';
import { CartModule } from './cart/cart.module';
import { OrderModule } from './order/order.module';
import { StripeModule } from './stripe/stripe.module';
import { StripeWebhookModule } from './stripe/stripe-webhook.module';
import { CacheModule } from '@nestjs/cache-manager';

@Module({
  controllers: [AppController],
  imports: [
    ProductModule,
    UserModule,
    ReviewModule,
    CategoryModule,
    UploadsModule,
    MailModule,
    WhitelistModule,
    CartModule,
    TypeOrmModule.forRoot(dataSourceOptions),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 10000,
          limit: 10,
        },
      ],
    }),

    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath:
        process.env.NODE_ENV !== 'production'
          ? `.env.${process.env.NODE_ENV}`
          : '.env',
    }),

    CacheModule.register({ isGlobal: true, ttl: 60 * 1000 * 5 }),
    OrderModule,
    StripeWebhookModule,
    StripeModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // consumer.apply(LoggerMiddleware).forRoutes({
    //   path: '*',
    // });
  }
}

//Local Data Base 

// inject: [ConfigService],
//       useFactory: (config: ConfigService) => {
//         return {
//           type: 'postgres',
//           database: config.get<string>('DB_NAME'),
//           host: config.get<string>('DB_HOST'),
//           port: config.get<number>('DB_PORT'),
//           username: config.get<string>('DB_USERNAME'),
//           password: config.get<string>('DB_PASSWORD'),
//           synchronize: process.env.NODE_ENV !== 'production',
//           entities: [Product, Review, User],
//         };
//       },