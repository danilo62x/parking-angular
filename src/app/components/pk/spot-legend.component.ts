import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { SPOT_STATES, SPOT_STATE_STYLE } from '@app/lib/parking';
import type { SpotState } from '@app/core/data/types';

type Item = SpotState | 'todos';

/** Legenda de cores do mapa; quando é interativa vira filtro. */
@Component({
  selector: 'app-spot-legend',
  standalone: true,
  imports: [TranslocoModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-2" *transloco="let t">
      @for (item of items; track item) {
        <button
          type="button"
          [disabled]="!interactive()"
          (click)="changed.emit(item)"
          [class]="
            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ' +
            (value() === item
              ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
              : 'border-themed text-muted hover:text-heading') +
            (interactive() ? '' : ' cursor-default')
          "
        >
          <span [class]="'h-2 w-2 rounded-full ' + dot(item)"></span>
          {{ item === 'todos' ? t('map.allStates') : t('spotState.' + item) }}
        </button>
      }
    </div>
  `,
})
export class SpotLegendComponent {
  readonly value = input<Item>('todos');
  /** Sem isto a legenda é só legenda. */
  readonly interactive = input(false);
  readonly changed = output<Item>();

  protected readonly items: Item[] = ['todos', ...SPOT_STATES];

  protected dot(item: Item) {
    return item === 'todos' ? 'bg-gradient-to-r from-brand-500 to-success-400' : SPOT_STATE_STYLE[item].dot;
  }
}
