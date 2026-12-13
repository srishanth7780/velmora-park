import mongoose from 'mongoose';

const RESERVED_KEYS = new Set(['page', 'limit', 'sort', 'fields', 'search', 'cursor']);
const ALLOWED_OPS = new Set(['gte', 'gt', 'lte', 'lt', 'ne', 'in']);

function coerceScalar(val) {
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val))) {
    return Number(val);
  }
  return val;
}

/**
 * Reusable Mongoose query builder supporting:
 * - Dynamic comparison filtering (?tier=Lower&price[gte]=50&price[lte]=130&aisle=true)
 * - Full-text search (?search=Velmora)
 * - Multi-field sorting (?sort=price,-sightlineScore)
 * - Field projection (?fields=row,seatNumber,status,price,coords3D)
 * - Offset pagination (?page=1&limit=50) AND Cursor pagination (?cursor=<objectId>&limit=100)
 */
export class ApiFeatures {
  constructor(Model, queryParams = {}, baseFilter = {}, options = {}) {
    this.Model = Model;
    this.queryParams = queryParams || {};
    this.filterObj = { ...baseFilter };
    this.allowedFilters = options.allowedFilters || null;
    this.allowedSortFields = options.allowedSortFields || null;
    this.defaultSort = options.defaultSort || { _id: 1 };
    this.maxLimit = options.maxLimit || 200;
    this.defaultLimit = options.defaultLimit || 50;
    this.sortObj = this.defaultSort;
    this.projectionStr = '';
    this.paginationMode = 'offset';
    this.page = 1;
    this.limit = this.defaultLimit;
    this.cursorId = null;
  }

  filter() {
    for (const [rawKey, rawVal] of Object.entries(this.queryParams)) {
      if (RESERVED_KEYS.has(rawKey) || rawVal === undefined || rawVal === '') continue;
      if (this.allowedFilters && !this.allowedFilters.includes(rawKey)) continue;

      if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
        const opMap = {};
        for (const [op, opVal] of Object.entries(rawVal)) {
          if (!ALLOWED_OPS.has(op) || opVal === undefined || opVal === '') continue;
          if (op === 'in') {
            opMap.$in = String(opVal)
              .split(',')
              .map((v) => coerceScalar(v.trim()));
          } else {
            opMap[`$${op}`] = coerceScalar(opVal);
          }
        }
        if (Object.keys(opMap).length > 0) {
          this.filterObj[rawKey] = opMap;
        }
      } else {
        this.filterObj[rawKey] = coerceScalar(rawVal);
      }
    }
    return this;
  }

  search() {
    const term = typeof this.queryParams.search === 'string' ? this.queryParams.search.trim() : '';
    if (term) {
      this.filterObj.$text = { $search: term };
    }
    return this;
  }

  sort() {
    if (typeof this.queryParams.sort === 'string' && this.queryParams.sort.trim()) {
      const sortSpec = {};
      for (const token of this.queryParams.sort.split(',')) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const dir = trimmed.startsWith('-') ? -1 : 1;
        const field = trimmed.replace(/^[+-]/, '');
        if (!field || field.startsWith('$') || field.includes('__proto__')) continue;
        if (this.allowedSortFields && !this.allowedSortFields.includes(field)) continue;
        sortSpec[field] = dir;
      }
      if (Object.keys(sortSpec).length > 0) {
        if (!sortSpec._id) sortSpec._id = 1;
        this.sortObj = sortSpec;
      }
    }
    return this;
  }

  selectFields() {
    if (typeof this.queryParams.fields === 'string' && this.queryParams.fields.trim()) {
      const safeFields = this.queryParams.fields
        .split(',')
        .map((f) => f.trim())
        .filter((f) => f && !f.startsWith('-') && !f.includes('password') && !f.includes('refreshTokens'));
      if (safeFields.length > 0) {
        this.projectionStr = safeFields.join(' ');
      }
    }
    return this;
  }

  paginate() {
    const rawLimit = Number(this.queryParams.limit);
    this.limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), this.maxLimit)
      : this.defaultLimit;

    if (this.queryParams.cursor && mongoose.Types.ObjectId.isValid(String(this.queryParams.cursor))) {
      this.paginationMode = 'cursor';
      this.cursorId = new mongoose.Types.ObjectId(String(this.queryParams.cursor));
    } else {
      this.paginationMode = 'offset';
      const rawPage = Number(this.queryParams.page);
      this.page = Number.isFinite(rawPage) ? Math.max(Math.trunc(rawPage), 1) : 1;
    }
    return this;
  }

  async execute({ populate = null } = {}) {
    if (this.paginationMode === 'cursor') {
      const cursorFilter = {
        ...this.filterObj,
        _id: { $gt: this.cursorId },
      };

      let query = this.Model.find(cursorFilter)
        .sort({ _id: 1 })
        .limit(this.limit + 1);

      if (this.projectionStr) query = query.select(this.projectionStr);
      if (populate) query = query.populate(populate);

      const docs = await query.lean();
      const hasNextPage = docs.length > this.limit;
      const items = hasNextPage ? docs.slice(0, this.limit) : docs;
      const nextCursor = hasNextPage && items.length > 0 ? String(items[items.length - 1]._id) : null;

      return {
        items,
        meta: {
          paginationMode: 'cursor',
          limit: this.limit,
          count: items.length,
          hasNextPage,
          nextCursor,
        },
      };
    }

    const skip = (this.page - 1) * this.limit;
    let query = this.Model.find(this.filterObj)
      .sort(this.sortObj)
      .skip(skip)
      .limit(this.limit);

    if (this.projectionStr) query = query.select(this.projectionStr);
    if (populate) query = query.populate(populate);

    const [items, total] = await Promise.all([
      query.lean(),
      this.Model.countDocuments(this.filterObj),
    ]);

    const totalPages = Math.max(Math.ceil(total / this.limit), 1);
    const hasNextPage = this.page < totalPages;
    const nextCursor = hasNextPage && items.length > 0 ? String(items[items.length - 1]._id) : null;

    return {
      items,
      meta: {
        paginationMode: 'offset',
        page: this.page,
        limit: this.limit,
        total,
        totalPages,
        hasNextPage,
        nextCursor,
      },
    };
  }
}
