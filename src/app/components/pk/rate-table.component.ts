import { ChangeDetectionStrategy, Component, TemplateRef, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { formatCurrency } from '@app/lib/format';
import { VEHICLE_ICON } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import type { Rate } from '@app/core/data/types';

/** Tabela de tarifas por tipo de veículo e faixa de tempo. */
@Component({
  selector: 'app-rate-table',
  standalone: true,
  imports: [TranslocoModule, NgTemplateOutlet, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="surface-card overflow-hidden rounded-2xl border" *transloco="let t">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[46rem] text-left text-sm">
          <thead>
            <tr class="border-b border-themed text-xs text-muted uppercase">
              <th class="px-4 py-3 font-medium">{{ t('rates.vehicle') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('rates.first') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('rates.extra') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('rates.tolerance') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('rates.daily') }}</th>
              <th class="px-4 py-3 font-medium">{{ t('rates.night') }}</th>
              @if (action()) {
                <th class="px-4 py-3"></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (rate of rates(); track rate.id) {
              <tr class="border-b border-themed last:border-0">
                <td class="px-4 py-3">
                  <span class="inline-flex items-center gap-2 font-medium text-heading">
                    <app-icon [name]="icon(rate)" [size]="16" class="text-brand-500" />
                    {{ t('vehicle.' + rate.type) }}
                  </span>
                </td>
                <td class="px-4 py-3 text-body">
                  {{
                    t(pl('rates.perPeriod', rate.firstPeriodMin), {
                      count: rate.firstPeriodMin,
                      price: money(rate.firstPrice)
                    })
                  }}
                </td>
                <td class="px-4 py-3 text-body">
                  {{
                    t(pl('rates.perPeriod', rate.extraPeriodMin), {
                      count: rate.extraPeriodMin,
                      price: money(rate.extraPrice)
                    })
                  }}
                </td>
                <td class="px-4 py-3 text-body">
                  {{ t(pl('rates.minutes', rate.toleranceMin), { count: rate.toleranceMin }) }}
                </td>
                <td class="px-4 py-3 text-body">{{ money(rate.dailyMax) }}</td>
                <td class="px-4 py-3 text-body">
                  {{ rate.nightExtra > 0 ? money(rate.nightExtra) : t('common.none') }}
                </td>
                @if (action()) {
                  <td class="px-4 py-3 text-right">
                    <ng-container [ngTemplateOutlet]="action()!" [ngTemplateOutletContext]="{ $implicit: rate }" />
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class RateTableComponent {
  readonly rates = input<Rate[]>([]);
  /** Coluna de ação por linha (editar, por exemplo). */
  readonly action = input<TemplateRef<{ $implicit: Rate }> | null>(null);

  private lang = activeLang();
  protected pl = usePlural();

  protected money = (value: number) => formatCurrency(value, this.lang());
  protected icon = (rate: Rate) => VEHICLE_ICON[rate.type];
}
