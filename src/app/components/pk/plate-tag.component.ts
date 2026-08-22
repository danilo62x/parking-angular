import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatPlate } from '@app/core/data/query';

/** Placa em caixa alta com cara de placa — formatada, nunca gravada com traço. */
@Component({
  selector: 'app-plate-tag',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      [class]="
        'inline-flex items-center rounded-md border border-themed bg-gray-50 font-mono font-semibold tracking-widest text-heading dark:bg-gray-800 ' +
        dim()
      "
    >
      {{ formatted() }}
    </span>
  `,
})
export class PlateTagComponent {
  readonly plate = input('');
  readonly size = input<'sm' | 'md'>('md');

  protected readonly formatted = computed(() => formatPlate(this.plate()));
  protected readonly dim = computed(() =>
    this.size() === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
  );
}
