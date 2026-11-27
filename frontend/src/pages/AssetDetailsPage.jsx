import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Image as ImageIcon, Pencil, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import DeleteAssetDialog from '../components/assets/DeleteAssetDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import PageHeading from '../components/common/PageHeading.jsx';
import Toast from '../components/common/Toast.jsx';
import {
  deleteAsset,
  fetchAsset,
  fetchAssetMovementHistory,
  getApiErrorMessage,
  getAssetImageUrl,
} from '../services/api/assetApi.js';

function formatTimestamp(value) {
  if (!value) {
    return 'Not provided';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not provided' : date.toLocaleString();
}

function movementLocation(movement, prefix) {
  const location = ['zone', 'aisle', 'rack', 'shelf_bin']
    .map((field) => movement[`${prefix}_${field}`])
    .filter(Boolean)
    .join(' · ');
  return location || 'Unassigned';
}

export default function AssetDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const deleteLock = useRef(false);
  const [asset, setAsset] = useState(null);
  const [notice, setNotice] = useState('');
  const [movementHistory, setMovementHistory] = useState(null);
  const [movementError, setMovementError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const validId = /^[1-9]\d*$/.test(id || '');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setAsset(null);
    setMovementHistory(null);
    setMovementError('');
    setImageFailed(false);
    setError('');
    setNotFound(false);

    if (!validId) {
      setError('The asset ID in the address is invalid.');
      setLoading(false);
      return () => {
        active = false;
        controller.abort();
      };
    }

    setLoading(true);
    fetchAsset(id, { signal: controller.signal })
      .then((result) => {
        if (active) {
          setAsset(result);
        }
      })
      .catch((requestError) => {
        if (active) {
          if (requestError?.response?.status === 404) {
            setNotFound(true);
          } else {
            setError(
              getApiErrorMessage(requestError, {
                notFoundMessage: 'The requested asset was not found.',
              }),
            );
          }
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    fetchAssetMovementHistory(id, { signal: controller.signal })
      .then((history) => {
        if (active) {
          setMovementHistory(history);
        }
      })
      .catch((requestError) => {
        if (active) {
          setMovementError(getApiErrorMessage(requestError));
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, reloadVersion, validId]);

  useEffect(() => {
    if (!location.state?.notice) {
      return;
    }
    setNotice(location.state.notice);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate]);

  if (loading) {
    return (
      <>
        <PageHeading description="Loading the selected warehouse asset." title="Asset Details" />
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <LoadingState label="Loading asset details" />
        </div>
      </>
    );
  }

  if (notFound) {
    return (
      <>
        <PageHeading
          description="Review the photograph and details for a registered asset."
          title="Asset Details"
        />
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <EmptyState
            action={
              <Link
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
                to="/assets"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Back to all assets
              </Link>
            }
            description="No asset with this database ID exists in the warehouse records."
            icon={ImageIcon}
            title="Asset not found"
          />
        </div>
      </>
    );
  }

  if (error || !asset) {
    return (
      <>
        <PageHeading
          description="Review the photograph and details for a registered asset."
          title="Asset Details"
        />
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <ErrorState
            message={error || 'The server did not return an asset record.'}
            onRetry={() => setReloadVersion((value) => value + 1)}
          />
        </div>
      </>
    );
  }

  const imageUrl = getAssetImageUrl(asset.image_path);

  async function confirmDelete() {
    if (deleteLock.current || !asset || String(asset.id) !== id) {
      setDeleteError('Could not verify the selected asset. Reload its details before deleting.');
      return;
    }

    deleteLock.current = true;
    setDeleting(true);
    setDeleteError('');

    try {
      const deleted = await deleteAsset(asset.id);
      if (String(deleted.id) !== String(asset.id)) {
        throw new Error('The server confirmed deletion of a different asset record.');
      }

      navigate('/assets', {
        replace: true,
        state: { notice: `Asset ${deleted.asset_id} was deleted successfully.` },
      });
    } catch (requestError) {
      setDeleteError(
        getApiErrorMessage(requestError, {
          notFoundMessage: `Asset ${asset.asset_id} was already deleted. Return to All Assets and refresh the list.`,
        }),
      );
    } finally {
      deleteLock.current = false;
      setDeleting(false);
    }
  }

  return (
    <>
      <Toast message={notice} onDismiss={() => setNotice('')} />
      <PageHeading
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
              to="/assets"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to all assets
            </Link>
            <Link
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
              to={`/assets/${encodeURIComponent(asset.id)}/edit`}
            >
              <Pencil aria-hidden="true" className="h-4 w-4" />
              Edit Asset
            </Link>
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={deleting || String(asset.id) !== id}
              onClick={() => {
                setDeleteError('');
                setDeleteDialogOpen(true);
              }}
              type="button"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              Delete Asset
            </button>
          </div>
        }
        description="Asset information supplied by the application."
        title="Asset Details"
      />

      <section
        aria-label={`Details for asset ${asset.asset_id}`}
        className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]"
      >
        <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {imageUrl && !imageFailed ? (
            <img
              alt={`Photograph of asset ${asset.asset_id}`}
              className="max-h-[560px] w-full rounded-lg object-contain"
              crossOrigin="use-credentials"
              onError={() => setImageFailed(true)}
              src={imageUrl}
            />
          ) : (
            <EmptyState
              compact
              description={
                asset.image_path
                  ? 'The stored photograph could not be loaded.'
                  : 'No photograph is available for this asset.'
              }
              icon={ImageIcon}
              title={asset.image_path ? 'Photograph could not be loaded' : 'Photograph unavailable'}
            />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Asset information</h2>
          <dl className="mt-5 divide-y divide-slate-100">
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Asset ID</dt>
              <dd className="mt-1 break-all text-sm font-semibold text-slate-900">{asset.asset_id || 'Not provided'}</dd>
            </div>
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Category</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">{asset.category || 'Not provided'}</dd>
            </div>
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Location</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {[asset.zone, asset.aisle, asset.rack, asset.shelf_bin].filter(Boolean).join(' · ') || 'Not assigned'}
              </dd>
            </div>
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</dt>
              <dd className="mt-1">
                <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
                  {asset.status || 'Available'}
                </span>
              </dd>
            </div>
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Created</dt>
              <dd className="mt-1 text-sm text-slate-700">{formatTimestamp(asset.created_at)}</dd>
            </div>
            <div className="py-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last updated</dt>
              <dd className="mt-1 text-sm text-slate-700">{formatTimestamp(asset.updated_at)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        aria-label={`Movement history for asset ${asset.asset_id}`}
        className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <h2 className="text-base font-semibold text-slate-900">Movement history</h2>
        {movementError ? (
          <p aria-live="polite" className="mt-4 text-sm text-rose-700" role="alert">
            {movementError}
          </p>
        ) : movementHistory === null ? (
          <p className="mt-4 text-sm text-slate-500">Loading movement history…</p>
        ) : movementHistory.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No location changes have been recorded.</p>
        ) : (
          <ol className="mt-4 divide-y divide-slate-100">
            {movementHistory.map((movement) => (
              <li className="grid gap-2 py-4 text-sm sm:grid-cols-[1fr_auto]" key={movement.id}>
                <div>
                  <p className="font-medium text-slate-900">
                    {movementLocation(movement, 'from')} <span aria-hidden="true">→</span>{' '}
                    {movementLocation(movement, 'to')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Recorded by {movement.moved_by || 'Unknown operator'}
                  </p>
                </div>
                <time className="text-xs text-slate-500" dateTime={movement.moved_at}>
                  {formatTimestamp(movement.moved_at)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <DeleteAssetDialog
        asset={deleteDialogOpen ? asset : null}
        error={deleteError}
        isDeleting={deleting}
        onCancel={() => {
          if (!deleteLock.current) {
            setDeleteDialogOpen(false);
            setDeleteError('');
          }
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
