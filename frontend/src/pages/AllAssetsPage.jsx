import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AssetTable from '../components/assets/AssetTable.jsx';
import DeleteAssetDialog from '../components/assets/DeleteAssetDialog.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import PageHeading from '../components/common/PageHeading.jsx';
import SearchField from '../components/common/SearchField.jsx';
import Toast from '../components/common/Toast.jsx';
import {
  deleteAsset,
  downloadAssetsCsv,
  fetchAssets,
  getApiErrorMessage,
  searchAssets,
} from '../services/api/assetApi.js';

const pageSize = 20;

export default function AllAssetsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const deleteLock = useRef(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [assets, setAssets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchTotal, setSearchTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [deletingAssetId, setDeletingAssetId] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [notice, setNotice] = useState('');
  const searchTerm = search.trim();
  const searching = Boolean(searchTerm);

  useEffect(() => {
    if (!location.state?.notice) {
      return;
    }
    setNotice(location.state.notice);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      const request = searching
        ? searchAssets(searchTerm, { signal: controller.signal })
        : fetchAssets({ page, limit: pageSize, signal: controller.signal });

      request
        .then((result) => {
          if (!active) {
            return;
          }
          if (!searching && page > Math.max(1, result.pagination.totalPages)) {
            setPage(Math.max(1, result.pagination.totalPages));
            return;
          }
          setAssets(result.assets);
          setPagination(result.pagination ?? null);
          setSearchTotal(searching ? result.total : null);
        })
        .catch((requestError) => {
          if (active) {
            setAssets([]);
            setPagination(null);
            setSearchTotal(null);
            setError(getApiErrorMessage(requestError));
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
          }
        });
    }, searching ? 300 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, reloadVersion, searchTerm, searching]);

  function updateSearch(value) {
    setSearch(value);
    setPage(1);
  }

  async function confirmDelete() {
    if (!selectedAsset || deleteLock.current) {
      return;
    }

    deleteLock.current = true;
    setDeletingAssetId(selectedAsset.id);
    setDeleteError('');

    try {
      const deleted = await deleteAsset(selectedAsset.id);
      if (String(deleted.id) !== String(selectedAsset.id)) {
        throw new Error('The server confirmed deletion of a different asset record.');
      }

      setNotice(`Asset ${deleted.asset_id} was deleted successfully.`);
      setSelectedAsset(null);
      setReloadVersion((value) => value + 1);
    } catch (requestError) {
      setDeleteError(
        getApiErrorMessage(requestError, {
          notFoundMessage: `Asset ${selectedAsset.asset_id} was already deleted. Refresh the list to see the current records.`,
        }),
      );
    } finally {
      deleteLock.current = false;
      setDeletingAssetId(null);
    }
  }

  async function exportCsv() {
    if (exporting) {
      return;
    }
    setExporting(true);
    setExportError('');
    try {
      await downloadAssetsCsv();
      setNotice('Asset report downloaded successfully.');
    } catch (requestError) {
      setExportError(getApiErrorMessage(requestError));
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <Toast message={notice} onDismiss={() => setNotice('')} />
      <PageHeading
        description="Browse and find registered warehouse equipment."
        title="All Assets"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={exporting}
              onClick={exportCsv}
              type="button"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              to="/assets/new"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add Asset
            </Link>
          </div>
        }
      />

      {exportError && (
        <p
          aria-live="polite"
          className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          role="alert"
        >
          {exportError}
        </p>
      )}

      <section
        aria-label="Asset search and list"
        className="rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <SearchField
            onChange={updateSearch}
            onClear={() => updateSearch('')}
            value={search}
          />
          <p aria-live="polite" className="text-xs text-slate-500">
            {searching
              ? searchTotal === null
                ? 'Searching by Asset ID…'
                : `${searchTotal} matching ${searchTotal === 1 ? 'asset' : 'assets'}`
              : pagination
                ? `${pagination.total} ${pagination.total === 1 ? 'asset' : 'assets'}`
                : 'Loading asset records…'}
          </p>
        </div>

        <div className="p-3 sm:p-5">
          {loading ? (
            <LoadingState label={searching ? 'Searching assets' : 'Loading assets'} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => setReloadVersion((value) => value + 1)} />
          ) : (
            <AssetTable
              assets={assets}
              deletingAssetId={deletingAssetId}
              emptyDescription={
                searching
                  ? `No assets match “${searchTerm}”.`
                  : 'Registered warehouse assets will appear here.'
              }
              emptyTitle={searching ? 'No matching assets' : 'No assets registered'}
              onDeleteAsset={(asset) => {
                setSelectedAsset(asset);
                setDeleteError('');
              }}
            />
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-slate-500">
            {searching
              ? 'Search results are returned by the asset API.'
              : 'Newest asset records are shown first.'}
          </p>
          <div aria-label="Pagination" className="flex items-center gap-2">
            <button
              aria-label="Previous page"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={loading || searching || !pagination || page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Previous
            </button>
            <span className="min-w-20 text-center text-xs text-slate-500">
              {searching || !pagination || pagination.totalPages === 0
                ? 'Page — of —'
                : `Page ${pagination.page} of ${pagination.totalPages}`}
            </span>
            <button
              aria-label="Next page"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={
                loading ||
                searching ||
                !pagination ||
                page >= pagination.totalPages
              }
              onClick={() => setPage((current) => current + 1)}
              type="button"
            >
              Next
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      <DeleteAssetDialog
        asset={selectedAsset}
        error={deleteError}
        isDeleting={deletingAssetId !== null}
        onCancel={() => {
          if (!deleteLock.current) {
            setSelectedAsset(null);
            setDeleteError('');
          }
        }}
        onConfirm={confirmDelete}
      />
    </>
  );
}
