import { ArrowUpRight, Image as ImageIcon, Package, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState.jsx';
import { getAssetImageUrl } from '../../services/api/assetApi.js';

function formatCreatedAt(value) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function AssetPhoto({ asset }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = getAssetImageUrl(asset.image_path);

  if (imageUrl && !imageFailed) {
    return (
      <img
        alt={`Photograph of asset ${asset.asset_id}`}
        className="h-11 w-14 rounded-md border border-slate-200 object-cover"
        crossOrigin="use-credentials"
        onError={() => setImageFailed(true)}
        src={imageUrl}
      />
    );
  }

  return (
    <span
      aria-label={`No photograph for asset ${asset.asset_id}`}
      className="flex h-11 w-14 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-400"
      role="img"
    >
      <ImageIcon aria-hidden="true" className="h-5 w-5" />
    </span>
  );
}

function AssetLink({ asset }) {
  return (
    <Link
      aria-label={`View details for ${asset.asset_id}`}
      className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
      state={{ asset }}
      to={`/assets/${encodeURIComponent(asset.id)}`}
    >
      View <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
    </Link>
  );
}

function AssetLocation({ asset }) {
  const location = [asset.zone, asset.aisle, asset.rack, asset.shelf_bin]
    .filter(Boolean)
    .join(' · ');
  return <span>{location || 'Not set'}</span>;
}

function AssetStatus({ status }) {
  return (
    <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
      {status || 'Available'}
    </span>
  );
}

function AssetActions({ asset, onDeleteAsset, isDeleting }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <AssetLink asset={asset} />
      <Link
        aria-label={`Edit asset ${asset.asset_id}`}
        className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
        to={`/assets/${encodeURIComponent(asset.id)}/edit`}
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
        <span className="sr-only sm:not-sr-only">Edit</span>
      </Link>
      {onDeleteAsset && (
        <button
          aria-label={`Delete asset ${asset.asset_id}`}
          className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isDeleting}
          onClick={() => onDeleteAsset(asset)}
          type="button"
        >
          <Trash2 aria-hidden="true" className="h-4 w-4" />
          <span className="sr-only sm:not-sr-only">Delete</span>
        </button>
      )}
    </div>
  );
}

function AssetCard({ asset, onDeleteAsset, isDeleting }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <AssetPhoto asset={asset} />
        <div className="min-w-0 flex-1">
          <p className="break-all font-semibold text-slate-900">{asset.asset_id}</p>
          <p className="mt-1 text-sm text-slate-600">{asset.category}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-500"><AssetLocation asset={asset} /></p>
          <div className="mt-2"><AssetStatus status={asset.status} /></div>
        </div>
        <p className="shrink-0 text-xs text-slate-500">Created {formatCreatedAt(asset.created_at)}</p>
        <AssetActions
          asset={asset}
          isDeleting={isDeleting}
          onDeleteAsset={onDeleteAsset}
        />
      </div>
    </article>
  );
}

export default function AssetTable({
  assets = [],
  emptyTitle,
  emptyDescription,
  emptyAction,
  onDeleteAsset,
  deletingAssetId,
}) {
  if (assets.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white">
        <EmptyState
          action={emptyAction}
          description={emptyDescription}
          icon={Package}
          title={emptyTitle}
        />
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3.5" scope="col">Photograph</th>
                <th className="px-5 py-3.5" scope="col">Asset ID</th>
                <th className="px-5 py-3.5" scope="col">Category</th>
                <th className="px-5 py-3.5" scope="col">Location</th>
                <th className="px-5 py-3.5" scope="col">Status</th>
                <th className="px-5 py-3.5" scope="col">Date Created</th>
                <th className="px-5 py-3.5 text-right" scope="col">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map((asset) => (
                <tr className="text-sm" key={asset.id}>
                  <td className="px-5 py-3.5"><AssetPhoto asset={asset} /></td>
                  <td className="break-all px-5 py-3.5 font-medium text-slate-900">{asset.asset_id}</td>
                  <td className="px-5 py-3.5 text-slate-600">{asset.category}</td>
                  <td className="px-5 py-3.5 text-slate-600"><AssetLocation asset={asset} /></td>
                  <td className="px-5 py-3.5"><AssetStatus status={asset.status} /></td>
                  <td className="px-5 py-3.5 text-slate-600">{formatCreatedAt(asset.created_at)}</td>
                  <td className="px-5 py-3.5 text-right">
                    <AssetActions
                      asset={asset}
                      isDeleting={deletingAssetId === asset.id}
                      onDeleteAsset={onDeleteAsset}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div aria-label="Asset list" className="space-y-3 md:hidden">
        {assets.map((asset) => (
          <AssetCard
            asset={asset}
            isDeleting={deletingAssetId === asset.id}
            key={asset.id}
            onDeleteAsset={onDeleteAsset}
          />
        ))}
      </div>
    </>
  );
}
