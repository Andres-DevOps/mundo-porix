import { Injectable, Logger } from '@nestjs/common';
import { maskPhone } from '../../common/utils/mask';
import {
  NotificationMessage,
  NotificationProvider,
} from './notification-provider.interface';

@Injectable()
export class EmailProvider implements NotificationProvider {
  readonly name = 'EmailProvider';
  readonly channel = 'email' as const;
  private readonly logger = new Logger(EmailProvider.name);

  send(message: NotificationMessage): Promise<void> {
    this.logger.log(
      `[email] notificación de cotización a destinatario ${maskPhone(message.to)} (canal ${message.channel})`,
    );
    return Promise.resolve();
  }
}
