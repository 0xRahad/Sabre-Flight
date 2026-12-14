import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface SabreTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface SabreTokenStatus {
  authenticated: boolean;
  tokenType: string;
  expiresInSeconds: number;
  expiresAt: string;
}

@Injectable()
export class SabreAuthService {
  private readonly logger = new Logger(SabreAuthService.name);
  private cachedToken: string | null = null;
  private cachedTokenType = 'Bearer';
  private tokenExpiresAt = 0;
  private inFlightRequest: Promise<string> | null = null;

  constructor(private readonly configService: ConfigService) {}

  async getAccessToken(): Promise<string> {
    const refreshBufferMs = 60_000;
    if (this.cachedToken && Date.now() < this.tokenExpiresAt - refreshBufferMs) {
      return this.cachedToken;
    }

    if (this.inFlightRequest) {
      return this.inFlightRequest;
    }

    this.inFlightRequest = this.fetchNewToken().finally(() => {
      this.inFlightRequest = null;
    });

    return this.inFlightRequest;
  }

  async getTokenStatus(): Promise<SabreTokenStatus> {
    await this.getAccessToken();
    const remainingMs = Math.max(0, this.tokenExpiresAt - Date.now());
    return {
      authenticated: true,
      tokenType: this.cachedTokenType,
      expiresInSeconds: Math.floor(remainingMs / 1000),
      expiresAt: new Date(this.tokenExpiresAt).toISOString(),
    };
  }

  private async fetchNewToken(): Promise<string> {
    const tokenUrl = this.getRequiredEnv('SABRE_TOKEN_URL');
    const credentials = this.buildBasicCredentials();

    let response: Response;
    try {
      response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ grant_type: 'client_credentials' }),
      });
    } catch (error) {
      this.logger.error('Failed to reach Sabre OAuth endpoint', error instanceof Error ? error.stack : undefined);
      throw new BadGatewayException('Unable to reach Sabre authentication service');
    }

    if (response.status === 401 || response.status === 403) {
      const errorBody = await response.text();
      this.logger.warn(
        `Sabre OAuth rejected credentials with status ${response.status}: ${errorBody}`,
      );
      throw new UnauthorizedException('Invalid Sabre API credentials');
    }

    if (!response.ok) {
      this.logger.error(`Sabre OAuth returned unexpected status ${response.status}`);
      throw new BadGatewayException(`Sabre authentication failed with status ${response.status}`);
    }

    const data = (await response.json()) as Partial<SabreTokenResponse>;
    if (!data.access_token || typeof data.expires_in !== 'number') {
      this.logger.error('Sabre OAuth response missing access_token or expires_in');
      throw new BadGatewayException('Invalid token response from Sabre');
    }

    this.cachedToken = data.access_token;
    this.cachedTokenType = data.token_type ?? 'Bearer';
    this.tokenExpiresAt = Date.now() + data.expires_in * 1000;

    return this.cachedToken;
  }

  private buildBasicCredentials(): string {
    const userId = this.getRequiredEnv('SABRE_USER_ID');
    const userPass = this.getRequiredEnv('SABRE_USER_PASS');
    const pcc = this.getRequiredEnv('SABRE_PCC');
    const domain = this.configService.get<string>('SABRE_DOMAIN') ?? 'AA';

    // Sabre REST OAuth2 requires Base64(Base64("V1:<userId>:<pcc>:<domain>") + ":" + Base64(password))
    const clientId = userId.startsWith('V1:') ? userId : `V1:${userId}:${pcc}:${domain}`;
    const encodedClientId = Buffer.from(clientId).toString('base64');
    const encodedSecret = Buffer.from(userPass).toString('base64');
    return Buffer.from(`${encodedClientId}:${encodedSecret}`).toString('base64');
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      this.logger.error(`Missing required environment variable: ${key}`);
      throw new InternalServerErrorException(`Missing configuration: ${key}`);
    }
    return value;
  }
}
