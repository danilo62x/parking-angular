import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import type { ApexOptions } from 'apexcharts';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { ApexChartComponent } from '@app/components/ui/apex-chart.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { KpiCardComponent } from '@app/components/pk/kpi-card.component';
import { OccupancyBarComponent } from '@app/components/pk/occupancy-bar.component';
import { PlateTagComponent } from '@app/components/pk/plate-tag.component';
import { VehicleTagComponent } from '@app/components/pk/vehicle-tag.component';
import { ParkingService } from '@app/core/services/parking.service';
import { DeskService } from '@app/core/services/desk.service';
import {
  averageStay,
  entriesOfDay,
  exitsOfDay,
  formatStay,
  lotById,
  occupancyByHour,
  occupancyOfLot,
  openTickets,
  revenueOfDay,
  revenueSeries,
  spotById,
  stayMinutes,
  subscriberById,
} from '@app/core/data/query';
import { formatCurrency, formatTime } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoModule,
    PageHeaderComponent,
    ApexChartComponent,
    EmptyStateComponent,
    IconComponent,
    KpiCardComponent,
    OccupancyBarComponent,
    PlateTagComponent,
    VehicleTagComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('dashboard.title')" [subtitle]="t('dashboard.subtitle', { lot: lotName() })">
        <a
          routerLink="/app/patio"
          class="flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="car" [size]="18" />
          {{ t('yard.newEntry') }}
        </a>
      </app-page-header>

      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <app-kpi-card
          [title]="t('dashboard.kpi.occupancy')"
          [value]="t('map.percent', { value: occupancy().percent })"
          [hint]="t('dashboard.kpi.occupancyHint', { occupied: occupancy().occupied, total: occupancy().total })"
          icon="parking"
          accent="brand"
          [hasContent]="true"
        >
          <app-occupancy-bar [occupancy]="occupancy()" [showLegend]="false" size="sm" />
        </app-kpi-card>
        <app-kpi-card
          [title]="t('dashboard.kpi.entries')"
          [value]="entries().length"
          [hint]="t(pl('dashboard.kpi.exitsHint', exits().length), { count: exits().length })"
          icon="log-in"
          accent="success"
        />
        <app-kpi-card
          [title]="t('dashboard.kpi.revenue')"
          [value]="money(revenue())"
          [hint]="t('dashboard.kpi.revenueHint')"
          icon="banknote"
          accent="warning"
        />
        <app-kpi-card
          [title]="t('dashboard.kpi.avgStay')"
          [value]="avgStay()"
          [hint]="t('dashboard.kpi.avgStayHint')"
          icon="timer"
          accent="info"
        />
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <section class="surface-card min-w-0 rounded-2xl border p-5 xl:col-span-2">
          <header class="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-heading">{{ t('dashboard.hourlyTitle') }}</h2>
              <p class="text-xs text-muted">{{ t('dashboard.hourlySubtitle') }}</p>
            </div>
            <span class="shrink-0 text-xs text-muted">
              {{ t(pl('dashboard.capacity', occupancy().total), { count: occupancy().total }) }}
            </span>
          </header>
          <app-apex-chart
            type="area"
            [height]="280"
            [series]="[{ name: t('dashboard.vehiclesInside'), data: hourlyData() }]"
            [options]="hourlyOptions()"
          />
        </section>

        <section class="surface-card min-w-0 rounded-2xl border p-5">
          <header class="mb-4">
            <h2 class="text-base font-semibold text-heading">{{ t('dashboard.revenueTitle') }}</h2>
            <p class="text-xs text-muted">{{ t('dashboard.revenueSubtitle') }}</p>
          </header>
          <app-apex-chart
            type="bar"
            [height]="280"
            [series]="[{ name: t('dashboard.kpi.revenue'), data: revenueData() }]"
            [options]="revenueOptions()"
          />
        </section>
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-2">
        <!-- Veículos no pátio -->
        <section class="surface-card min-w-0 rounded-2xl border">
          <header class="flex items-center justify-between gap-3 border-b border-themed px-5 py-4">
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-heading">{{ t('dashboard.insideTitle') }}</h2>
              <p class="text-xs text-muted">
                {{ t(pl('dashboard.insideCount', inside().length), { count: inside().length }) }}
              </p>
            </div>
            <a routerLink="/app/patio" class="shrink-0 text-sm font-medium text-brand-600 hover:text-brand-700">
              {{ t('common.seeAll') }}
            </a>
          </header>
          @if (inside().length === 0) {
            <app-empty-state
              icon="car"
              [title]="t('dashboard.insideEmpty')"
              [description]="t('dashboard.insideEmptyDesc')"
            />
          } @else {
            <ul class="divide-y divide-themed">
              @for (row of insideRows(); track row.ticket.id) {
                <li class="flex items-center gap-3 px-5 py-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <app-plate-tag [plate]="row.ticket.plate" size="sm" />
                      @if (row.isSubscriber) {
                        <span
                          class="rounded-full bg-blue-light-50 px-2 py-0.5 text-[11px] font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
                        >
                          {{ t('subscribers.badge') }}
                        </span>
                      }
                    </div>
                    <p class="mt-1 truncate text-xs text-muted">
                      {{ row.spotCode }} · {{ t('yard.since', { time: row.entryTime }) }}
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <app-vehicle-tag [type]="row.ticket.type" [iconOnly]="true" />
                    <p class="mt-1 font-mono text-xs text-heading">{{ row.stay }}</p>
                  </div>
                </li>
              }
            </ul>
          }
        </section>

        <!-- Saídas recentes -->
        <section class="surface-card min-w-0 rounded-2xl border">
          <header class="flex items-center justify-between gap-3 border-b border-themed px-5 py-4">
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-heading">{{ t('dashboard.exitsTitle') }}</h2>
              <p class="text-xs text-muted">
                {{ t(pl('dashboard.exitsCount', exits().length), { count: exits().length }) }}
              </p>
            </div>
            <a routerLink="/app/caixa" class="shrink-0 text-sm font-medium text-brand-600 hover:text-brand-700">
              {{ t('appNav.cash') }}
            </a>
          </header>
          @if (exits().length === 0) {
            <app-empty-state
              icon="log-out"
              [title]="t('dashboard.exitsEmpty')"
              [description]="t('dashboard.exitsEmptyDesc')"
            />
          } @else {
            <ul class="divide-y divide-themed">
              @for (row of exitRows(); track row.ticket.id) {
                <li class="flex items-center gap-3 px-5 py-3">
                  <div class="min-w-0 flex-1">
                    <app-plate-tag [plate]="row.ticket.plate" size="sm" />
                    <p class="mt-1 truncate text-xs text-muted">
                      {{ row.stay }} · {{ t('payMethod.' + (row.ticket.method ?? 'dinheiro')) }}
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="text-sm font-semibold text-heading">
                      {{ row.ticket.method === 'mensalista' ? t('charge.free') : money(row.ticket.amount ?? 0) }}
                    </p>
                    <p class="text-xs text-muted">{{ row.exitTime }}</p>
                  </div>
                </li>
              }
            </ul>
          }
        </section>
      </div>
    </div>
  `,
})
export class DashboardPageComponent {
  private parking = inject(ParkingService);
  private desk = inject(DeskService);
  private lang = activeLang();

  protected pl = usePlural();

  constructor() {
    usePageTitle('dashboard.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());

  protected readonly lotName = computed(() => lotById(this.parking.lots(), this.desk.lotId())?.name ?? '');

  protected readonly occupancy = computed(() =>
    occupancyOfLot(this.parking.spots(), this.parking.tickets(), this.desk.lotId())
  );

  protected readonly inside = computed(() =>
    openTickets(this.parking.tickets(), this.desk.lotId()).sort((a, b) => b.entryAt.localeCompare(a.entryAt))
  );

  protected readonly entries = computed(() => entriesOfDay(this.parking.tickets(), this.desk.lotId()));
  protected readonly exits = computed(() => exitsOfDay(this.parking.tickets(), this.desk.lotId()));
  protected readonly revenue = computed(() => revenueOfDay(this.parking.tickets(), this.desk.lotId()));
  protected readonly avgStay = computed(() => formatStay(averageStay(this.parking.tickets(), this.desk.lotId())));

  private readonly hourly = computed(() => occupancyByHour(this.parking.tickets(), this.desk.lotId()));
  private readonly revenue14 = computed(() => revenueSeries(this.parking.tickets(), this.desk.lotId(), 14));

  protected readonly hourlyData = computed(() => this.hourly().map((p) => p.value));
  protected readonly revenueData = computed(() => this.revenue14().map((p) => p.value));

  protected readonly hourlyOptions = computed<ApexOptions>(() => ({
    xaxis: { categories: this.hourly().map((p) => p.label), tickAmount: 8 },
    yaxis: { max: Math.max(this.occupancy().total, ...this.hourly().map((p) => p.value)) },
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05 } },
    stroke: { curve: 'smooth', width: 2 },
  }));

  protected readonly revenueOptions = computed<ApexOptions>(() => {
    const lang = this.lang();
    return {
      xaxis: { categories: this.revenue14().map((p) => p.label), tickAmount: 6 },
      plotOptions: { bar: { borderRadius: 4, columnWidth: '55%' } },
      yaxis: { labels: { formatter: (v: number) => formatCurrency(v, lang) } },
    };
  });

  protected readonly insideRows = computed(() => {
    const lang = this.lang();
    const spots = this.parking.spots();
    const subs = this.parking.subscribers();
    return this.inside()
      .slice(0, 6)
      .map((ticket) => ({
        ticket,
        spotCode: spotById(spots, ticket.spotId)?.code ?? '',
        isSubscriber: ticket.subscriberId !== null && Boolean(subscriberById(subs, ticket.subscriberId)),
        entryTime: formatTime(ticket.entryAt, lang),
        stay: formatStay(stayMinutes(ticket.entryAt)),
      }));
  });

  protected readonly exitRows = computed(() => {
    const lang = this.lang();
    return this.exits()
      .slice(0, 6)
      .map((ticket) => ({
        ticket,
        stay: formatStay(stayMinutes(ticket.entryAt, ticket.exitAt)),
        exitTime: ticket.exitAt ? formatTime(ticket.exitAt, lang) : '',
      }));
  });
}
