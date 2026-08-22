import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { formatCurrency } from '@app/lib/format';
import { formatStay } from '@app/core/data/query';
import { activeLang } from '@app/lib/lang';
import { pluralKey } from '@app/lib/i18n';
import type { ChargeLine, ChargeResult, Rate } from '@app/core/data/types';

/** Uma linha já traduzida da memória de cálculo. */
interface RenderedLine {
  id: string;
  label: string;
  amount: number;
}

/** As linhas cujo texto muda com o número (`_one` / `_other`). */
const PLURAL_LINES = new Set(['dailyLine', 'extraLine', 'nightLine']);

/**
 * A memória do cálculo da saída — uma linha por parcela da tarifa, não só o
 * total. Primeira faixa, faixas adicionais, teto da diária e adicional
 * noturno aparecem separados.
 */
@Component({
  selector: 'app-charge-breakdown',
  standalone: true,
  imports: [TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3" *transloco="let t">
      @if (!bare()) {
        <div class="flex items-center justify-between gap-3">
          <h4 class="text-sm font-semibold text-heading">{{ t('charge.title') }}</h4>
          <span class="text-xs text-muted">{{ t('charge.stay', { value: stay() }) }}</span>
        </div>
      }

      @if (charge().subscriber) {
        <div
          class="flex items-start gap-2 rounded-lg bg-blue-light-50 px-3 py-2.5 text-xs text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
        >
          <app-icon name="ticket" [size]="16" class="mt-0.5 shrink-0" />
          <span>{{ t('charge.subscriberNote') }}</span>
        </div>
      }

      @if (charge().withinTolerance && rate()) {
        <div
          class="flex items-start gap-2 rounded-lg bg-success-50 px-3 py-2.5 text-xs text-success-700 dark:bg-success-500/15 dark:text-success-500"
        >
          <app-icon name="check-circle" [size]="16" class="mt-0.5 shrink-0" />
          <span>{{
            t(pl('charge.toleranceNote', rate()!.toleranceMin), { count: rate()!.toleranceMin })
          }}</span>
        </div>
      }

      <ul class="divide-y divide-themed rounded-xl border border-themed">
        @for (line of lines(); track line.id) {
          <li class="flex items-start justify-between gap-3 px-3.5 py-2.5">
            <span class="min-w-0 text-xs text-body">{{ line.label }}</span>
            <span
              [class]="
                'shrink-0 font-mono text-sm font-medium ' + (line.amount < 0 ? 'text-success-600' : 'text-heading')
              "
            >
              {{ money(line.amount) }}
            </span>
          </li>
        }
        @if (lines().length === 0) {
          <li class="px-3.5 py-2.5 text-xs text-muted">{{ t('charge.noLines') }}</li>
        }
      </ul>

      <div class="flex items-end justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-3 dark:bg-gray-800/60">
        <div class="min-w-0">
          <p class="text-xs text-muted">{{ t('charge.total') }}</p>
          @if (charge().cappedByDaily) {
            <p class="mt-0.5 text-[11px] text-success-600">{{ t('charge.cappedNote') }}</p>
          }
        </div>
        <p class="shrink-0 text-title-sm font-bold text-heading">{{ money(charge().total) }}</p>
      </div>
    </div>
  `,
})
export class ChargeBreakdownComponent {
  readonly charge = input.required<ChargeResult>();
  readonly rate = input<Rate | undefined>(undefined);
  /** Esconde o cabeçalho quando o cartão já tem título. */
  readonly bare = input(false);

  private transloco = inject(TranslocoService);
  private langSignal = activeLang();

  protected readonly stay = computed(() => formatStay(this.charge().minutes));

  protected pl = (base: string, count: number) => pluralKey(base, count, this.langSignal());

  protected money = (value: number) => formatCurrency(value, this.langSignal());

  /**
   * As linhas já traduzidas: `price` entra formatado como moeda e as chaves
   * com plural passam por `Intl.PluralRules` do idioma ativo.
   */
  protected readonly lines = computed<RenderedLine[]>(() => {
    const lang = this.langSignal();
    return this.charge().lines.map((line: ChargeLine, index: number) => {
      const params: Record<string, string | number> = { ...(line.params ?? {}) };
      if (params['price'] != null) params['price'] = formatCurrency(Number(params['price']), lang);
      const key = PLURAL_LINES.has(line.key)
        ? pluralKey(`charge.lines.${line.key}`, Number(line.params?.['count'] ?? 0), lang)
        : `charge.lines.${line.key}`;
      return { id: `${line.key}-${index}`, label: this.transloco.translate(key, params), amount: line.amount };
    });
  });
}
