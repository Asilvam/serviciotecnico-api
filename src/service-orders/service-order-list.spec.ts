import {
  chileMonthStart,
  serviceOrderListPipeline,
  serviceOrderScope,
} from './service-order-list';
import { ServiceOrderStatus } from './service-order.entity';

describe('service order views', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');

  it('starts months at local midnight in Chile in both UTC offsets', () => {
    expect(chileMonthStart('2026-05').toISOString()).toBe(
      '2026-05-01T04:00:00.000Z',
    );
    expect(chileMonthStart('2026-12').toISOString()).toBe(
      '2026-12-01T03:00:00.000Z',
    );
    expect(
      serviceOrderScope('history', new Date('2026-12-01T02:59:59.999Z')),
    ).toMatchObject({
      $or: [
        { createdAt: { $lt: new Date('2026-11-01T03:00:00.000Z') } },
        { createdAt: null },
      ],
    });
  });

  it('includes this month and earlier open orders inside the technician scope', () => {
    expect(serviceOrderScope('work', now, 'technician-test')).toEqual({
      technicianId: 'technician-test',
      $or: [
        {
          createdAt: {
            $gte: new Date('2026-12-01T03:00:00.000Z'),
            $lt: new Date('2027-01-01T03:00:00.000Z'),
          },
        },
        {
          $or: [
            { createdAt: { $lt: new Date('2026-12-01T03:00:00.000Z') } },
            { createdAt: null },
          ],
          status: {
            $nin: [ServiceOrderStatus.DELIVERED, ServiceOrderStatus.CANCELLED],
          },
        },
      ],
    });
  });

  it('only includes earlier closed orders in history', () => {
    expect(serviceOrderScope('history', now, 'technician-test')).toEqual({
      technicianId: 'technician-test',
      $or: [
        { createdAt: { $lt: new Date('2026-12-01T03:00:00.000Z') } },
        { createdAt: null },
      ],
      status: {
        $in: [ServiceOrderStatus.DELIVERED, ServiceOrderStatus.CANCELLED],
      },
    });
  });

  it('uses the same month and status for paging and the unpaginated export', () => {
    const filters = {
      view: 'history' as const,
      month: '2026-11',
      status: ServiceOrderStatus.DELIVERED,
      search: 'OT-[.]*',
    };
    const scope = serviceOrderScope('history', now);
    const list = serviceOrderListPipeline(filters, scope, 2);
    const excel = serviceOrderListPipeline(filters, scope);
    const regex = /OT-\[\.\]\*/i;
    const month = {
      $match: {
        createdAt: {
          $gte: new Date('2026-11-01T03:00:00.000Z'),
          $lt: new Date('2026-12-01T03:00:00.000Z'),
        },
      },
    };
    const status = { $match: { status: ServiceOrderStatus.DELIVERED } };
    expect(list).toContainEqual({ $match: scope });
    const searchConditions = (pipeline: { $match?: { $or?: object[] } }[]) =>
      pipeline.flatMap((stage) => stage.$match?.$or ?? []);
    expect(searchConditions(list)).toContainEqual({ orderNumber: regex });
    expect(searchConditions(list)).toContainEqual({ customerName: regex });
    expect(list.at(-1)).toMatchObject({
      $facet: {
        items: [
          month,
          status,
          { $skip: 25 },
          { $limit: 25 },
          expect.anything(),
          expect.anything(),
        ],
        counts: [month, expect.anything()],
      },
    });
    expect(excel.slice(0, 3)).toEqual([{ $match: scope }, month, status]);
    expect(searchConditions(excel)).toContainEqual({ orderNumber: regex });
    expect(searchConditions(excel)).toContainEqual({ customerName: regex });
    expect(excel.some((stage) => '$limit' in stage || '$skip' in stage)).toBe(
      false,
    );
  });
});
