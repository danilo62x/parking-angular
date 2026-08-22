import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { AuthService } from '@app/core/services/auth.service';
import { UiService } from '@app/core/services/ui.service';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import { occupancyOfLot, pendingSubscribers } from '@app/core/data/query';

interface NavItem {
  to: string;
  labelKey: string;
  icon: string;
  exact?: boolean;
}

const SECTIONS: { titleKey: string; items: NavItem[] }[] = [
  {
    titleKey: 'appNav.operationSection',
    items: [
      { to: '/app', labelKey: 'appNav.dashboard', icon: 'dashboard', exact: true },
      { to: '/app/patio', labelKey: 'appNav.yard', icon: 'car' },
      { to: '/app/mapa', labelKey: 'appNav.map', icon: 'grid' },
    ],
  },
  {
    titleKey: 'appNav.registrySection',
    items: [
      { to: '/app/mensalistas', labelKey: 'appNav.subscribers', icon: 'users' },
      { to: '/app/tarifas', labelKey: 'appNav.rates', icon: 'tag' },
    ],
  },
  {
    titleKey: 'appNav.financeSection',
    items: [{ to: '/app/caixa', labelKey: 'appNav.cash', icon: 'cash-register' }],
  },
  {
    titleKey: 'appNav.settingsSection',
    items: [{ to: '/app/configuracoes', labelKey: 'appNav.settings', icon: 'settings' }],
  },
];

@Component({
  selector: 'app-app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      [style.width]="ui.sidebarCollapsed() ? '90px' : '280px'"
      [class]="
        'surface-sidebar fixed top-0 left-0 z-50 flex h-screen flex-col overflow-y-hidden border-r px-4 transition-[transform,width] duration-300 lg:static lg:translate-x-0 ' +
        (ui.sidebarMobileOpen() ? 'translate-x-0' : '-translate-x-full')
      "
      *transloco="let t"
    >
      <div
        [class]="
          'flex items-center pt-7 pb-6 ' + (ui.sidebarCollapsed() ? 'justify-center' : 'justify-between')
        "
      >
        <a routerLink="/app" class="flex min-w-0 items-center gap-2.5">
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white shadow-theme-sm"
          >
            <app-icon name="parking" [size]="18" />
          </span>
          @if (!ui.sidebarCollapsed()) {
            <span data-brand-text class="truncate text-lg font-semibold">{{ t('brand') }}</span>
          }
        </a>
        @if (!ui.sidebarCollapsed()) {
          <button
            type="button"
            class="is-sidebar-inactive hidden h-8 w-8 items-center justify-center rounded-lg border border-themed lg:flex"
            (click)="ui.toggleSidebar()"
            [title]="t('appNav.collapse')"
          >
            <app-icon name="chevron-right" [size]="14" class="rotate-180" />
          </button>
        }
      </div>

      <div class="no-scrollbar flex flex-col gap-5 overflow-y-auto pb-4">
        @for (section of sections; track section.titleKey) {
          <nav>
            @if (!ui.sidebarCollapsed()) {
              <h3 class="mb-2 px-2 text-[11px] font-semibold tracking-wider uppercase">{{ t(section.titleKey) }}</h3>
            }
            <ul class="flex flex-col gap-1">
              @for (item of section.items; track item.to) {
                <li>
                  <a
                    [routerLink]="item.to"
                    routerLinkActive
                    #rla="routerLinkActive"
                    [routerLinkActiveOptions]="{ exact: !!item.exact }"
                    [class]="navLinkClass(rla.isActive)"
                    [title]="ui.sidebarCollapsed() ? t(item.labelKey) : null"
                    (click)="ui.toggleSidebarMobile(false)"
                  >
                    <app-icon [name]="item.icon" [size]="20" />
                    @if (!ui.sidebarCollapsed()) {
                      <span class="min-w-0 flex-1 truncate">{{ t(item.labelKey) }}</span>
                    }
                    @if (!ui.sidebarCollapsed() && item.to === '/app/mensalistas' && pending() > 0) {
                      <span class="rounded-full bg-error-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {{ pending() }}
                      </span>
                    }
                  </a>
                </li>
              }
            </ul>
          </nav>
        }
      </div>

      <div class="mt-auto space-y-3 border-t border-themed py-4">
        @if (!ui.sidebarCollapsed()) {
          <div class="rounded-xl bg-brand-50 p-4 dark:bg-brand-500/10">
            <p class="text-xs font-medium text-muted">{{ t('appNav.occupancyNow') }}</p>
            <p class="mt-0.5 text-sm font-semibold text-heading">
              {{ occupancy().occupied }}/{{ occupancy().total }} · {{ occupancy().percent }}%
            </p>
            <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/70 dark:bg-gray-900/40">
              <div class="h-full rounded-full bg-brand-500" [style.width.%]="occupancy().percent"></div>
            </div>
            <a
              routerLink="/app/mapa"
              class="mt-3 flex h-9 w-full items-center justify-center rounded-lg bg-brand-500 text-xs font-medium text-white transition hover:bg-brand-600"
            >
              {{ t('appNav.openMap') }}
            </a>
          </div>
        }
        <button
          type="button"
          [class]="navLinkClass(false)"
          [title]="ui.sidebarCollapsed() ? t('appNav.logout') : null"
          (click)="handleLogout()"
        >
          <app-icon name="logout" [size]="20" />
          @if (!ui.sidebarCollapsed()) {
            <span>{{ t('appNav.logout') }}</span>
          }
        </button>
      </div>
    </aside>
  `,
})
export class AppSidebarComponent {
  protected ui = inject(UiService);
  private auth = inject(AuthService);
  private parking = inject(ParkingService);
  private desk = inject(DeskService);
  private router = inject(Router);

  protected readonly sections = SECTIONS;

  protected readonly occupancy = computed(() =>
    occupancyOfLot(this.parking.spots(), this.parking.tickets(), this.desk.lotId())
  );

  protected readonly pending = computed(
    () => pendingSubscribers(this.parking.subscribers()).filter((s) => s.lotId === this.desk.lotId()).length
  );

  protected navLinkClass(active: boolean) {
    return (
      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ' +
      (this.ui.sidebarCollapsed() ? 'justify-center ' : '') +
      (active ? 'is-sidebar-active' : 'is-sidebar-inactive')
    );
  }

  protected handleLogout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
