import React, { useState } from 'react';
import { X, Download, ExternalLink, Loader } from 'lucide-react';

interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentUrl: string;
  documentName?: string;
  onDownload?: () => void;
}

export default function DocumentViewerModal({
  isOpen,
  onClose,
  documentUrl,
  documentName = 'Document',
  onDownload
}: DocumentViewerModalProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  if (!isOpen) return null;

  const getFileExtension = (url: string) => {
    const match = url.match(/\.([^.?#]+)(?:[?#]|$)/);
    return match ? match[1].toLowerCase() : '';
  };

  const fileExtension = getFileExtension(documentUrl);
  const isPDF = fileExtension === 'pdf';

  const handleDownload = () => {
    if (onDownload) {
      onDownload();
    } else {
      fetch(documentUrl)
        .then(response => response.blob())
        .then(blob => {
          const blobUrl = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = documentName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(blobUrl);
        })
        .catch(err => {
          console.error('Download failed:', err);
          window.open(documentUrl, '_blank');
        });
    }
  };

  const handleOpenFullscreen = () => {
    window.open(documentUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-gray-800 truncate">{documentName}</h3>
            <p className="text-sm text-gray-500">{fileExtension.toUpperCase() || 'FILE'}</p>
          </div>

          <div className="flex items-center gap-2 ml-4">
            <button
              onClick={handleDownload}
              title="Download document"
              className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              onClick={handleOpenFullscreen}
              title="Open in full page"
              className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
            >
              <ExternalLink className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              title="Close modal"
              className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden bg-gray-100 relative">
          {isLoading && !hasError && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
              <div className="text-center">
                <Loader className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
                <p className="text-gray-600 text-sm">Loading document...</p>
              </div>
            </div>
          )}

          {hasError ? (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
              <div className="text-center p-6">
                <p className="text-gray-700 font-semibold mb-2">Unable to preview document</p>
                <p className="text-gray-600 text-sm mb-4">
                  This file type cannot be previewed in the browser.
                </p>
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={handleDownload}
                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download Instead
                  </button>
                  <button
                    onClick={handleOpenFullscreen}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open in New Tab
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {isPDF ? (
                <iframe
                  src={`${documentUrl}#toolbar=1&navpanes=0`}
                  className="w-full h-full border-none"
                  onLoad={() => setIsLoading(false)}
                  onError={() => {
                    setIsLoading(false);
                    setHasError(true);
                  }}
                  title={documentName}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6">
                  <div className="text-center">
                    <p className="text-gray-700 font-semibold mb-2">
                      {fileExtension.toUpperCase()} Document
                    </p>
                    <p className="text-gray-600 text-sm mb-4">
                      Preview not available for this file type
                    </p>
                    <p className="text-gray-600 text-sm mb-6">
                      Click the download or open button to view this file
                    </p>
                    <div className="flex gap-3 justify-center flex-wrap">
                      <button
                        onClick={handleDownload}
                        className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download
                      </button>
                      <button
                        onClick={handleOpenFullscreen}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition flex items-center gap-2"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Open in New Tab
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
