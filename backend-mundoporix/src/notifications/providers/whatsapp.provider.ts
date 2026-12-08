import { Injectable, Logger } from '@nestjs/common';
import { maskPhone } from '../../common/utils/mask';
import {
  NotificationMessage,
  NotificationProvider,
} from './notification-provider.interface';

@Injectable()
export class WhatsAppProvider implements NotificationProvider {
  readonly name = 'WhatsAppProvider';
  readonly channel = 'whatsapp' as const;
  private readonly logger = new Logger(WhatsAppProvider.name);

  send(message: NotificationMessage): Promise<void> {
    this.logger.log(
      `[whatsapp] notificación de cotización a destinatario ${maskPhone(message.to)} (canal ${message.channel})`,
    );
    return Promise.resolve();
  }
}
