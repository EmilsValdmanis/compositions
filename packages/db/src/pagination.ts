export interface Page {
  page: number;
  pageSize: number;
}

export function pageOffset({ page, pageSize }: Page) {
  return (page - 1) * pageSize;
}

export function pageInfo({ page, pageSize }: Page, totalItems: number) {
  return { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) };
}
