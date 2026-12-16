import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { warnAboutMissingApiKeys } from './common/api-keys/api-keys';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // OpenAI and Anthropic keys are optional: the server starts without them,
  // and only the features that need a missing key answer 503.
  warnAboutMissingApiKeys(app.get(ConfigService));

  // The Expo app running on web issues cross-origin requests (and CORS preflights).
  // Native builds don't need this, but without it the web target can't reach the API.
  app.enableCors({ origin: true });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const config = new DocumentBuilder()
    .setTitle('Sayra API')
    .setDescription('Sayra backend API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
