import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AssetFields from '../components/assets/AssetFields.jsx';
import ImageUploadField from '../components/assets/ImageUploadField.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import PageHeading from '../components/common/PageHeading.jsx';
import {
  fetchAsset,
  getApiErrorMessage,
  getAssetImageUrl,
  updateAsset,
} from '../services/api/assetApi.js';

function assetFieldsFromRecord(asset) {
  return {
    assetId: asset.asset_id ?? '',
    category: asset.category ?? '',
    zone: asset.zone ?? '',
    aisle: asset.aisle ?? '',
    rack: asset.rack ?? '',
    shelfBin: asset.shelf_bin ?? '',
    status: asset.status ?? 'Available',
  };
}

export default function EditAssetPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const submissionLock = useRef(false);
  const [asset, setAsset] = useState(null);
  const [fields, setFields] = useState(null);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState('');
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const validId = /^[1-9]\d*$/.test(id || '');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setAsset(null);
    setFields(null);
    setLoadError('');

    if (!validId) {
      setLoadError('The asset ID in the address is invalid.');
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);
    fetchAsset(id, { signal: controller.signal })
      .then((record) => {
        if (active) {
          setAsset(record);
          setFields(assetFieldsFromRecord(record));
        }
      })
      .catch((requestError) => {
        if (active) {
          setLoadError(getApiErrorMessage(requestError, {
            notFoundMessage: 'The requested asset was not found.',
          }));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, validId]);

  function updateField(name, value) {
    setFields((current) => ({ ...current, [name]: value }));
    setStatus(null);
  }

  function updateImage(nextImage, error) {
    setImage(nextImage);
    setImageError(error);
    setStatus(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    setStatus(null);

    if (!fields?.assetId.trim() || !fields.category.trim() || imageError) {
      setStatus({ type: 'error', message: 'Please correct the highlighted fields.' });
      return;
    }
    if (isSubmitting || submissionLock.current) {
      return;
    }

    submissionLock.current = true;
    setIsSubmitting(true);
    try {
      await updateAsset(id, {
        ...fields,
        assetId: fields.assetId.trim(),
        category: fields.category.trim(),
        image,
      });
      navigate(`/assets/${encodeURIComponent(id)}`, {
        replace: true,
        state: { notice: 'Asset details updated successfully.' },
      });
    } catch (requestError) {
      setStatus({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return (
      <>
        <PageHeading description="Loading the selected warehouse asset." title="Edit Asset" />
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <LoadingState label="Loading asset for editing" />
        </div>
      </>
    );
  }

  if (loadError || !asset || !fields) {
    return (
      <>
        <PageHeading description="Update warehouse asset information." title="Edit Asset" />
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <ErrorState
            message={loadError || 'The server did not return an asset record.'}
            onRetry={() => window.location.reload()}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeading
        description={`Update details for asset ${asset.asset_id}.`}
        title="Edit Asset"
      />
      <form
        className="max-w-3xl rounded-xl border border-slate-200 bg-white shadow-sm"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="space-y-6 p-5 sm:p-7">
          <AssetFields
            disabled={isSubmitting}
            onBlur={(name) => setTouched((current) => ({ ...current, [name]: true }))}
            onChange={updateField}
            submitted={submitted}
            touched={touched}
            values={fields}
          />
          <ImageUploadField
            currentImageUrl={getAssetImageUrl(asset.image_path)}
            disabled={isSubmitting}
            error={imageError}
            file={image}
            onChange={updateImage}
            required={false}
          />

          {status && (
            <div
              aria-live="polite"
              className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${
                status.type === 'error'
                  ? 'bg-rose-50 text-rose-800'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
              role="status"
            >
              {status.type === 'error' ? (
                <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{status.message}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            to={`/assets/${encodeURIComponent(id)}`}
          >
            Cancel
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </>
  );
}
