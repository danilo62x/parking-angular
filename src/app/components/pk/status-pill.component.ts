import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { BadgeComponent } from '@app/components/ui/badge.component';
import type { SubscriberStatus } from '@app/core/data/query';

const COLOR: Record<SubscriberStatus, 'success' | 'warning' | 'error' | 'gray'> = {
  'em-dia': 'success',
  'a-vencer': 'warning',
  vencido: 'error',
  inativo: 'gray',
};

/** Situação da mensalidade — derivada de `paidMonths` + dia de vencimento. */
@Component({
  selector: 'app-status-pill',
  standalone: true,
  imports: [TranslocoModule, BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-badge [color]="color()" [dot]="true">{{ 'subscriberStatus.' + status() | transloco }}</app-badge>
  `,
})
export class StatusPillComponent {
  readonly status = input.required<SubscriberStatus>();
  protected readonly color = computed(() => COLOR[this.status()]);
}
