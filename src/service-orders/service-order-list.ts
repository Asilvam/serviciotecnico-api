import type { Document } from 'mongodb';
import { todayInChile } from './estimated-delivery-date';
import {
  ServiceOrderPriority,
  ServiceOrderStatus,
} from './service-order.entity';
import type { ListServiceOrdersDto } from './dto/list-service-orders.dto';

export const ORDER_PAGE_SIZE = 25;

const closedStatuses = [
  ServiceOrderStatus.DELIVERED,
  ServiceOrderStatus.CANCELLED,
];
export const publicStatusLabels: Record<ServiceOrderStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En proceso',
  waiting_parts: 'En espera de repuestos',
  completed: 'Completada',
  delivered: 'Entregada',
  cancelled: 'Cancelada',
};
const priorityLabels: Record<ServiceOrderPriority, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
};

export function chileMonthStart(month: string): Date {
  const day = `${month}-01`;
  const nominal = Date.parse(`${day}T00:00:00Z`);
  const oneDay = 86400000;
  let before = nominal - oneDay;
  let after = nominal + oneDay;
  // Find the first instant of the Chilean date, including any change of UTC offset.
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (todayInChile(new Date(middle)) < day) before = middle;
    else after = middle;
  }
  return new Date(after);
}

function followingMonth(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

export function serviceOrderScope(
  view: ListServiceOrdersDto['view'],
  now: Date,
  technicianId?: string,
): Document {
  const currentMonth = todayInChile(now).slice(0, 7);
  const start = chileMonthStart(currentMonth);
  const previous = {
    $or: [{ createdAt: { $lt: start } }, { createdAt: null }],
  };
  const roleFilter = technicianId ? { technicianId } : {};

  return view === 'history'
    ? { ...roleFilter, ...previous, status: { $in: closedStatuses } }
    : {
        ...roleFilter,
        $or: [
          {
            createdAt: {
              $gte: start,
              $lt: chileMonthStart(followingMonth(currentMonth)),
            },
          },
          { ...previous, status: { $nin: closedStatuses } },
        ],
      };
}

function nameLookup(from: string, id: string, as: string): Document {
  return {
    $lookup: {
      from,
      let: {
        lookupId: {
          $convert: {
            input: `$${id}`,
            to: 'objectId',
            onError: null,
            onNull: null,
          },
        },
      },
      pipeline: [
        { $match: { $expr: { $eq: ['$_id', '$$lookupId'] } } },
        {
          $project: {
            _id: 0,
            name: 1,
            ...(from === 'customers' ? { rut: 1 } : {}),
          },
        },
      ],
      as,
    },
  };
}

const names: Document[] = [
  nameLookup('customers', 'customerId', 'customerMatch'),
  nameLookup('technicians', 'technicianId', 'technicianMatch'),
  {
    $set: {
      customerName: {
        $ifNull: [{ $first: '$customerMatch.name' }, '$customerName'],
      },
      technicianName: {
        $ifNull: [{ $first: '$technicianMatch.name' }, '$technicianName'],
      },
    },
  },
];

function fieldsMatching<T extends string>(
  labels: Record<T, string>,
  matches: (label: string) => boolean,
) {
  return (Object.keys(labels) as T[]).filter((state) => matches(labels[state]));
}

function searchMatch(query: string): Document {
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const statuses = fieldsMatching(
    publicStatusLabels,
    (label) =>
      pattern.test(label) || pattern.test(label.replace('En espera', 'Espera')),
  );
  const priorities = fieldsMatching(priorityLabels, (label) =>
    pattern.test(label),
  );
  const fields = [
    'orderNumber',
    'customerId',
    'customerName',
    'customerMatch.rut',
    'deviceType',
    'deviceBrand',
    'deviceModel',
    'technicianName',
  ];

  return {
    $match: {
      $or: [
        ...fields.map((field) => ({ [field]: pattern })),
        { status: { $in: statuses } },
        { priority: { $in: priorities } },
        ...(statuses.includes(ServiceOrderStatus.PENDING)
          ? [{ status: null }]
          : []),
        ...(priorities.includes(ServiceOrderPriority.MEDIUM)
          ? [{ priority: null }]
          : []),
      ],
    },
  };
}

export function serviceOrderListPipeline(
  filters: ListServiceOrdersDto,
  scope: Document,
  page?: number,
): Document[] {
  const query = filters.search?.trim();
  const history = filters.view === 'history';
  const monthFilter =
    history && filters.month
      ? [
          {
            $match: {
              createdAt: {
                $gte: chileMonthStart(filters.month),
                $lt: chileMonthStart(followingMonth(filters.month)),
              },
            },
          },
        ]
      : [];
  const statusFilter = filters.status
    ? [
        {
          $match:
            filters.status === ServiceOrderStatus.PENDING
              ? {
                  $or: [
                    { status: ServiceOrderStatus.PENDING },
                    { status: null },
                  ],
                }
              : { status: filters.status },
        },
      ]
    : [];
  const sort = { $sort: { createdAt: -1, _id: -1 } };
  const output: Document[] = [
    ...(!query ? names : []),
    { $set: { id: { $toString: '$_id' } } },
    { $project: { customerMatch: 0, technicianMatch: 0 } },
  ];
  const search = query ? [...names, searchMatch(query)] : [];

  if (page === undefined) {
    return [
      { $match: scope },
      ...monthFilter,
      ...statusFilter,
      sort,
      ...search,
      ...output,
    ];
  }

  return [
    { $match: scope },
    sort,
    ...search,
    {
      $facet: {
        items: [
          ...monthFilter,
          ...statusFilter,
          { $skip: (page - 1) * ORDER_PAGE_SIZE },
          { $limit: ORDER_PAGE_SIZE },
          ...output,
        ],
        counts: [
          ...monthFilter,
          {
            $group: {
              _id: { $ifNull: ['$status', ServiceOrderStatus.PENDING] },
              count: { $sum: 1 },
            },
          },
        ],
        ...(history
          ? {
              months: [
                { $match: { createdAt: { $type: 'date' } } },
                {
                  $group: {
                    _id: {
                      $dateToString: {
                        date: '$createdAt',
                        format: '%Y-%m',
                        timezone: 'America/Santiago',
                      },
                    },
                  },
                },
                { $sort: { _id: -1 } },
              ],
            }
          : {}),
      },
    },
  ];
}
