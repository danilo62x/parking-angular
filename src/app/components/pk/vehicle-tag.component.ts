import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { VEHICLE_ICON } from '@app/lib/parking';
import type { VehicleType } from '@app/core/data/types';

@Component({
  selector: 'app-vehicle-tag',
  standalone: true,
  imports: [TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-1.5 text-sm text-body" [title]="'vehicle.' + type() | transloco">
      <app-icon [name]="icon()" [size]="size()" class="shrink-0 text-brand-500" />
      @if (!iconOnly()) {
        <span class="truncate">{{ 'vehicle.' + type() | transloco }}</span>
      }
    </span>
  `,
})
export class VehicleTagComponent {
  readonly type = input.required<VehicleType>();
  /** Só o ícone, sem o rótulo (usado em listas apertadas). */
  readonly iconOnly = input(false);
  readonly size = input(15);

  protected readonly icon = computed(() => VEHICLE_ICON[this.type()]);
}
