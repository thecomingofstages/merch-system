"use client";

import type { OrderStatus, PaymentStatus, Purchase } from "@merch/shared";
import { Button, Price, Select } from "@merch/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useOrderCount } from "@/components/OrderCountProvider";
import { listOrders } from "@/lib/api";
import {
  formatBangkokDateTime,
  formatBuyerSummary,
  mapOrderError,
  orderItemCount,
  orderTotal,
  shortOrderId,
} from "@/lib/orders";
import { COPY, formatOrderStatus, formatPaymentStatus } from "./copy";

const STATUS_OPTIONS: OrderStatus[] = ["ORDERED", "SHIPPING", "ARRIVED"];
const PAYMENT_OPTIONS: PaymentStatus[] = ["PENDING_CHECK", "VERIFIED", "REJECTED", "REFUND_DUE"];

function StatusLabel({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center rounded-sm border border-line bg-raised px-2 py-0.5 text-small font-medium text-fg">
      {text}
    </span>
  );
}

export default function OrdersPage() {
  const { count: newOrderCount, refresh: refreshOrderCount } = useOrderCount();

  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | "">("");
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [orders, setOrders] = useState<Purchase[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


  useEffect(() => {
    let active = true;
    void refreshOrderCount();

    listOrders({
      status: statusFilter || undefined,
      payment_status: paymentFilter || undefined,
      page,
    })
      .then((res) => {
        if (!active) return;
        setOrders(res.orders);
        setTotal(res.total);
        setPageSize(res.page_size);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const msg = mapOrderError(err);
        if (msg) setError(msg);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, paymentFilter, refreshOrderCount, reloadNonce, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = statusFilter !== "" || paymentFilter !== "";

  return (
    <div className="flex flex-col gap-6">
      {/* Header with New-Order Badge */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-h2 font-semibold text-fg">{COPY.pageTitle}</h1>
          {newOrderCount > 0 ? (
            <span
              aria-label={COPY.newOrdersBadgeLabel(newOrderCount)}
              className="inline-flex min-w-7 items-center justify-center rounded-sm bg-fg px-2 py-0.5 text-small font-semibold tabular-nums text-canvas"
            >
              {newOrderCount}
            </span>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:max-w-lg">
        <Select
          id="orders-status-filter"
          label={COPY.statusFilterLabel}
          value={statusFilter}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setStatusFilter(e.target.value as OrderStatus | "");
          }}
        >
          <option value="">{COPY.filterAll}</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {formatOrderStatus(st)}
            </option>
          ))}
        </Select>

        <Select
          id="orders-payment-filter"
          label={COPY.paymentFilterLabel}
          value={paymentFilter}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setPaymentFilter(e.target.value as PaymentStatus | "");
          }}
        >
          <option value="">{COPY.filterAll}</option>
          {PAYMENT_OPTIONS.map((pst) => (
            <option key={pst} value={pst}>
              {formatPaymentStatus(pst)}
            </option>
          ))}
        </Select>
      </div>

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger bg-surface p-4 text-small text-danger"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setLoading(true);
              setReloadNonce((n) => n + 1);
            }}
          >
            {COPY.retry}
          </Button>
        </div>
      ) : null}

      {/* Orders Table / Empty / Loading */}
      {loading && orders.length === 0 ? (
        <p className="text-small text-fg-2">{COPY.loading}</p>
      ) : orders.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface p-6 text-small text-fg-2">
          {hasFilters ? COPY.emptyNoMatchingOrders : COPY.emptyNoOrders}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-collapse text-left text-small">
              <caption className="sr-only">{COPY.tableCaption}</caption>
              <thead>
                <tr className="border-b border-line bg-raised text-fg">
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colCreatedAt}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colBuyer}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colItemCount}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colTotal}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colPaymentStatus}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {COPY.colShippingStatus}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    {COPY.colActions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((order) => {
                  const buyerText = formatBuyerSummary(order);
                  const shortId = shortOrderId(order._id);

                  return (
                    <tr key={order._id} className="bg-surface hover:bg-raised">
                      <td className="px-4 py-3 whitespace-nowrap text-fg">
                        <div className="flex flex-col">
                          <Link
                            href={`/orders/${order._id}`}
                            className="font-semibold text-gold underline-offset-2 hover:underline"
                          >
                            {shortId}
                          </Link>
                          <span className="text-fg-2">
                            {formatBangkokDateTime(order.created_at)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-fg">
                        <Link
                          href={`/orders/${order._id}`}
                          className="font-medium text-fg hover:text-gold-hover hover:underline"
                        >
                          {buyerText}
                        </Link>
                        {order.email_invalid ? <span className="ml-2 rounded-sm border border-danger px-2 py-0.5 text-small text-danger">{COPY.invalidEmail}</span> : null}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-fg">
                        {orderItemCount(order)}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-fg">
                        <Price amount={orderTotal(order)} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel text={formatPaymentStatus(order.payment_status)} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel text={formatOrderStatus(order.status)} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/orders/${order._id}`}
                          aria-label={`${COPY.viewOrder} ${shortId}`}
                          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-3 font-medium text-fg hover:bg-raised"
                        >
                          {COPY.viewOrder}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-small text-fg">
            <span>{COPY.pageInfo(page, totalPages, total)}</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1 || loading}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                {COPY.prevPage}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages || loading}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
              >
                {COPY.nextPage}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
