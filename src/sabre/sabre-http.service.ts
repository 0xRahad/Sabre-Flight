import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SabreAuthService } from './sabre-auth.service.js';

@Injectable()
export class SabreHttpService {
  private readonly logger = new Logger(SabreHttpService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly sabreAuthService: SabreAuthService,
  ) {}

  async post<TResponse>(path: string, body: unknown): Promise<TResponse> {
    const baseUrl = this.getBaseUrl();
    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const token = await this.sabreAuthService.getAccessToken();

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      this.logger.error(`Sabre request failed: ${path}`, error instanceof Error ? error.stack : undefined);
      throw new BadGatewayException('Unable to reach Sabre API');
    }

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.warn(`Sabre API ${path} returned ${response.status}: ${errorText}`);

      if (response.status === 400) {
        throw new BadRequestException('Invalid request sent to Sabre API');
      }
      if (response.status === 401 || response.status === 403) {
        throw new UnauthorizedException('Sabre API authorization failed');
      }
      throw new BadGatewayException(`Sabre API error (${response.status})`);
    }

    return (await response.json()) as TResponse;
  }

  private getBaseUrl(): string {
    const configured = this.configService.get<string>('SABRE_API_BASE_URL');
    if (configured) {
      return configured.replace(/\/+$/, '');
    }

    const tokenUrl = this.configService.get<string>('SABRE_TOKEN_URL');
    if (tokenUrl) {
      return new URL(tokenUrl).origin;
    }

    return 'https://api.cert.platform.sabre.com';
  }
}
