import {
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  FileArchive,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import Swal from "sweetalert2";

type Backup = {
  filename: string;
  size: number;
  created_at: string;
};

type BackupInfo = {
  success: boolean;
  database_name: string;
  database_size: number;
  backup_count: number;
  last_backup: Backup | null;
};

export default function DatabaseBackup() {
  // ------------------------------------------------
  // STATE
  // ------------------------------------------------

  const [creatingBackup, setCreatingBackup] = useState(false);

  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");

  const [backupInfo, setBackupInfo] =
    useState<BackupInfo | null>(null);

  const [backups, setBackups] = useState<Backup[]>([]);

  const [loadingInfo, setLoadingInfo] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [databaseConnected, setDatabaseConnected] =
    useState<boolean | null>(null);

  const [databaseStatusMessage, setDatabaseStatusMessage] =
    useState("");

  const [downloadingBackup, setDownloadingBackup] =
    useState<string | null>(null);

  // ------------------------------------------------
  // API BASE URL
  // ------------------------------------------------

  const API_BASE_URL = "http://localhost:8000";

  // ------------------------------------------------
  // FORMAT FILE SIZE
  // ------------------------------------------------

  const formatFileSize = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes < 0) {
      return "—";
    }

    if (bytes === 0) {
      return "0 Bytes";
    }

    const units = [
      "Bytes",
      "KB",
      "MB",
      "GB",
      "TB",
    ];

    const index = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    );

    return (
      parseFloat(
        (bytes / Math.pow(1024, index)).toFixed(2)
      ) +
      " " +
      units[index]
    );
  };

  // ------------------------------------------------
  // FORMAT DATE
  // ------------------------------------------------

  const formatDate = (date: string) => {
    if (!date) {
      return "Unknown date";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Unknown date";
    }

    return parsedDate.toLocaleString(
      "en-MY",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  };

  // ------------------------------------------------
  // FETCH BACKUP INFORMATION
  //
  // This endpoint also verifies that the backend
  // can communicate with PostgreSQL.
  // ------------------------------------------------

  const fetchBackupInfo = useCallback(async () => {
    try {
      setLoadingInfo(true);

      const response = await fetch(
        `${API_BASE_URL}/admin/database/backup-info`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      let data: any = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        setDatabaseConnected(false);

        const message =
          data?.detail ||
          `Server returned ${response.status}.`;

        setDatabaseStatusMessage(message);

        throw new Error(
          data?.detail ||
            "Failed to retrieve database information."
        );
      }

      setBackupInfo(data);

      // If backup-info successfully returns,
      // the backend was able to query PostgreSQL.
      setDatabaseConnected(true);

      setDatabaseStatusMessage(
        data?.database_name
          ? `Connected to ${data.database_name}`
          : "PostgreSQL database connection is active."
      );

    } catch (error) {
      console.error(
        "Backup information error:",
        error
      );

      setDatabaseConnected(false);

      setDatabaseStatusMessage(
        error instanceof Error
          ? error.message
          : "Unable to connect to the database."
      );
    } finally {
      setLoadingInfo(false);
    }
  }, []);





  

  // ------------------------------------------------
  // FETCH BACKUP HISTORY
  // ------------------------------------------------

  const fetchBackupHistory = useCallback(async () => {
    try {
      setLoadingHistory(true);

      const response = await fetch(
        `${API_BASE_URL}/admin/database/backups`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      let data: any = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          data?.detail ||
            "Failed to retrieve backup history."
        );
      }

      setBackups(
        Array.isArray(data?.backups)
          ? data.backups
          : []
      );

    } catch (error) {
      console.error(
        "Backup history error:",
        error
      );

      setBackups([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // ------------------------------------------------
  // LOAD DATA
  // ------------------------------------------------

  useEffect(() => {
    fetchBackupInfo();
    fetchBackupHistory();
  }, [
    fetchBackupInfo,
    fetchBackupHistory,
  ]);

  // ------------------------------------------------
  // CREATE DATABASE BACKUP
  // ------------------------------------------------

const createBackup = async () => {
  if (creatingBackup) {
    return;
  }

  const result = await Swal.fire({
    title: "Create Database Backup?",
    text: "A complete PostgreSQL backup will be created. This may take a few moments.",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Yes, create backup",
    cancelButtonText: "Cancel",
    reverseButtons: true,
    confirmButtonColor: "#4f46e5",
  });

  if (!result.isConfirmed) {
    return;
  }

  setCreatingBackup(true);
  setBackupMessage("");
  setBackupError("");

  Swal.fire({
    title: "Creating Backup...",
    text: "Please wait while PostgreSQL creates the database backup.",
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => {
      Swal.showLoading();
    },
  });

  try {
    const response = await fetch(
      `${API_BASE_URL}/admin/database/backup`,
      {
        method: "POST",
      }
    );

    let data: any = null;

    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.detail || "Database backup failed."
      );
    }

    const filename = data?.filename || "backup file";

    setBackupMessage(
      `Backup created successfully: ${filename}`
    );

    await Promise.all([
      fetchBackupInfo(),
      fetchBackupHistory(),
    ]);

    await Swal.fire({
      icon: "success",
      title: "Backup Created!",
      html: `
        <p style="margin-bottom: 8px;">
          Your PostgreSQL database backup was created successfully.
        </p>
        <p style="font-size: 13px; color: #6b7280; word-break: break-all;">
          ${filename}
        </p>
      `,
      confirmButtonText: "OK",
      confirmButtonColor: "#4f46e5",
    });

  } catch (error) {
    console.error(
      "Database backup error:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Database backup failed.";

    setBackupError(message);

    await Swal.fire({
      icon: "error",
      title: "Backup Failed",
      text: message,
      confirmButtonText: "OK",
      confirmButtonColor: "#dc2626",
    });

  } finally {
    setCreatingBackup(false);
  }
};

  // ------------------------------------------------
  // DOWNLOAD BACKUP
  //
  // Fetch the file as a Blob instead of using
  // window.open(). This makes the browser download
  // the .dump file rather than displaying a new tab.
  // ------------------------------------------------

  const downloadBackup = async (
    filename: string
  ) => {
    if (!filename || downloadingBackup) {
      return;
    }

    setDownloadingBackup(filename);
    setBackupError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/admin/database/backups/${encodeURIComponent(
          filename
        )}/download`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        let errorMessage =
          "Failed to download backup.";

        try {
          const data = await response.json();

          errorMessage =
            data?.detail || errorMessage;
        } catch {
          // Keep default error message.
        }

        throw new Error(errorMessage);
      }

      const blob = await response.blob();

      if (blob.size === 0) {
        throw new Error(
          "The backup file is empty."
        );
      }

      const downloadUrl =
        window.URL.createObjectURL(blob);

      const link =
        document.createElement("a");

      link.href = downloadUrl;
      link.download = filename;

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.URL.revokeObjectURL(
        downloadUrl
      );

    } catch (error) {
      console.error(
        "Backup download error:",
        error
      );

      setBackupError(
        error instanceof Error
          ? error.message
          : "Failed to download backup."
      );

    } finally {
      setDownloadingBackup(null);
    }
  };

  // ------------------------------------------------
  // REFRESH
  // ------------------------------------------------

  const refreshBackupData = async () => {
    setBackupMessage("");
    setBackupError("");

    await Promise.all([
      fetchBackupInfo(),
      fetchBackupHistory(),
    ]);
  };

  // ------------------------------------------------
  // RENDER
  // ------------------------------------------------

  return (
    <div className="p-6 space-y-6">

      {/* ------------------------------------------------
          PAGE HEADER
      ------------------------------------------------ */}

      <div className="flex items-start justify-between gap-4">

        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Database Backup
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Manage database backups and recovery for
            the Stratify system.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshBackupData}
          disabled={
            loadingInfo ||
            loadingHistory
          }
          className="
            inline-flex items-center gap-2
            px-3 py-2
            border border-gray-200
            rounded-lg
            text-sm font-medium
            text-gray-600
            hover:bg-gray-50
            disabled:opacity-50
            disabled:cursor-not-allowed
            transition
          "
        >
          <RefreshCw
            size={15}
            className={
              loadingInfo || loadingHistory
                ? "animate-spin"
                : ""
            }
          />

          Refresh
        </button>

      </div>

      {/* ------------------------------------------------
          DATABASE STATUS
      ------------------------------------------------ */}

      <div className="bg-white border rounded-xl p-5">

        <div className="flex items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="
              w-10 h-10
              rounded-lg
              bg-indigo-100
              flex items-center justify-center
            ">
              <Database
                size={20}
                className="text-indigo-600"
              />
            </div>

            <div>
              <h2 className="font-semibold text-gray-800">
                Database Status
              </h2>

              <p className="text-sm text-gray-500">
                PostgreSQL database connection
              </p>
            </div>

          </div>

          {/* STATUS */}

          {loadingInfo ? (

            <div className="flex items-center gap-2">

              <Loader2
                size={16}
                className="text-gray-400 animate-spin"
              />

              <span className="text-sm font-medium text-gray-500">
                Checking...
              </span>

            </div>

          ) : databaseConnected ? (

            <div className="flex items-center gap-2">

              <CheckCircle2
                size={17}
                className="text-green-500"
              />

              <div className="text-right">

                <span className="block text-sm font-medium text-green-600">
                  Connected
                </span>

                {backupInfo?.database_name && (
                  <span className="block text-xs text-gray-400 mt-0.5">
                    {backupInfo.database_name}
                  </span>
                )}

              </div>

            </div>

          ) : (

            <div className="flex items-center gap-2">

              <XCircle
                size={17}
                className="text-red-500"
              />

              <span className="text-sm font-medium text-red-600">
                Disconnected
              </span>

            </div>

          )}

        </div>

        {/* STATUS MESSAGE */}

        {!loadingInfo &&
          databaseStatusMessage && (
            <div
              className={`
                mt-4
                rounded-lg
                px-3 py-2
                text-xs
                ${
                  databaseConnected
                    ? "bg-green-50 text-green-700"
                    : "bg-red-50 text-red-700"
                }
              `}
            >
              {databaseStatusMessage}
            </div>
          )}

      </div>

      {/* ------------------------------------------------
          CREATE BACKUP
      ------------------------------------------------ */}

      <div className="bg-white border rounded-xl p-6">

        <div className="flex items-start gap-4">

          <div className="
            w-11 h-11
            rounded-lg
            bg-blue-100
            flex items-center justify-center
          ">
            <HardDrive
              size={22}
              className="text-blue-600"
            />
          </div>

          <div className="flex-1">

            <h2 className="text-lg font-semibold text-gray-800">
              Create Database Backup
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Create a complete backup of the
              Stratify PostgreSQL database.
            </p>

            <button
              type="button"
              onClick={createBackup}
              disabled={
                creatingBackup ||
                databaseConnected === false
              }
              className="
                mt-5
                inline-flex
                items-center
                gap-2
                px-4 py-2.5
                bg-indigo-600
                text-white
                rounded-lg
                text-sm
                font-medium
                hover:bg-indigo-700
                disabled:opacity-50
                disabled:cursor-not-allowed
                transition-all
              "
            >

              {creatingBackup ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <Download size={16} />
              )}

              {creatingBackup
                ? "Creating Backup..."
                : "Create Backup"}

            </button>

            {/* SUCCESS */}

            {backupMessage && (
              <p className="mt-3 text-sm text-green-600">
                ✓ {backupMessage}
              </p>
            )}

            {/* ERROR */}

            {backupError && (
              <p className="mt-3 text-sm text-red-600">
                ✕ {backupError}
              </p>
            )}

          </div>

        </div>

      </div>

      {/* ------------------------------------------------
          BACKUP INFORMATION
      ------------------------------------------------ */}

      <div className="
        grid
        grid-cols-1
        md:grid-cols-3
        gap-4
      ">

        {/* LAST BACKUP */}

        <div className="
          bg-white
          border
          rounded-xl
          p-5
        ">

          <div className="
            flex
            items-center
            gap-3
            mb-3
          ">

            <RefreshCw
              size={18}
              className="text-gray-500"
            />

            <span className="
              text-sm
              font-medium
              text-gray-600
            ">
              Last Backup
            </span>

          </div>

          {loadingInfo ? (

            <p className="text-sm text-gray-400">
              Loading...
            </p>

          ) : backupInfo?.last_backup ? (

            <>
              <p className="
                text-lg
                font-semibold
                text-gray-800
              ">
                {formatDate(
                  backupInfo.last_backup.created_at
                )}
              </p>

              <p
                className="
                  text-xs
                  text-gray-400
                  mt-1
                  truncate
                "
                title={
                  backupInfo.last_backup.filename
                }
              >
                {backupInfo.last_backup.filename}
              </p>
            </>

          ) : (

            <>
              <p className="
                text-lg
                font-semibold
                text-gray-800
              ">
                No backup yet
              </p>

              <p className="
                text-xs
                text-gray-400
                mt-1
              ">
                Waiting for first backup
              </p>
            </>

          )}

        </div>

        {/* DATABASE SIZE */}

        <div className="
          bg-white
          border
          rounded-xl
          p-5
        ">

          <div className="
            flex
            items-center
            gap-3
            mb-3
          ">

            <HardDrive
              size={18}
              className="text-gray-500"
            />

            <span className="
              text-sm
              font-medium
              text-gray-600
            ">
              Database Size
            </span>

          </div>

          {loadingInfo ? (

            <p className="text-sm text-gray-400">
              Loading...
            </p>

          ) : (

            <>
              <p className="
                text-lg
                font-semibold
                text-gray-800
              ">
                {backupInfo
                  ? formatFileSize(
                      backupInfo.database_size
                    )
                  : "—"}
              </p>

              <p className="
                text-xs
                text-gray-400
                mt-1
              ">
                PostgreSQL database
              </p>
            </>

          )}

        </div>

        {/* BACKUP PROTECTION */}

        <div className="
          bg-white
          border
          rounded-xl
          p-5
        ">

          <div className="
            flex
            items-center
            gap-3
            mb-3
          ">

            <ShieldCheck
              size={18}
              className="text-gray-500"
            />

            <span className="
              text-sm
              font-medium
              text-gray-600
            ">
              Backup Protection
            </span>

          </div>

          <p className="
            text-lg
            font-semibold
            text-gray-800
          ">
            SuperAdmin Only
          </p>

          <p className="
            text-xs
            text-gray-400
            mt-1
          ">
            Restricted system-level operation
          </p>

        </div>

      </div>

      {/* ------------------------------------------------
          BACKUP HISTORY
      ------------------------------------------------ */}

      <div className="
        bg-white
        border
        rounded-xl
        overflow-hidden
      ">

        {/* HEADER */}

        <div className="
          p-5
          border-b
          flex
          items-center
          justify-between
          gap-4
        ">

          <div>

            <h2 className="
              font-semibold
              text-gray-800
            ">
              Backup History
            </h2>

            <p className="
              text-sm
              text-gray-500
              mt-1
            ">
              Previously created database backups.
            </p>

          </div>

          <div className="
            text-sm
            text-gray-500
            whitespace-nowrap
          ">
            {backupInfo?.backup_count ?? backups.length}{" "}
            backup
            {(backupInfo?.backup_count ??
              backups.length) === 1
              ? ""
              : "s"}
          </div>

        </div>

        {/* LOADING */}

        {loadingHistory ? (

          <div className="
            p-10
            text-center
          ">

            <Loader2
              size={28}
              className="
                mx-auto
                text-gray-300
                animate-spin
              "
            />

            <p className="
              mt-3
              text-sm
              text-gray-400
            ">
              Loading backup history...
            </p>

          </div>

        ) : backups.length === 0 ? (

          /* EMPTY */

          <div className="
            p-10
            text-center
          ">

            <Database
              size={32}
              className="
                mx-auto
                text-gray-300
              "
            />

            <p className="
              mt-3
              text-sm
              font-medium
              text-gray-500
            ">
              No backups available
            </p>

            <p className="
              text-xs
              text-gray-400
              mt-1
            ">
              Created backups will appear here.
            </p>

          </div>

        ) : (

          /* HISTORY */

          <div className="divide-y">

            {backups.map((backup) => {

              const isDownloading =
                downloadingBackup ===
                backup.filename;

              return (
                <div
                  key={backup.filename}
                  className="
                    p-5
                    flex
                    items-center
                    justify-between
                    gap-4
                    hover:bg-gray-50
                    transition
                  "
                >

                  {/* FILE INFO */}

                  <div className="
                    flex
                    items-center
                    gap-4
                    min-w-0
                  ">

                    <div className="
                      w-10
                      h-10
                      rounded-lg
                      bg-gray-100
                      flex
                      items-center
                      justify-center
                      shrink-0
                    ">

                      <FileArchive
                        size={18}
                        className="text-gray-600"
                      />

                    </div>

                    <div className="min-w-0">

                      <p
                        className="
                          text-sm
                          font-medium
                          text-gray-800
                          truncate
                        "
                        title={backup.filename}
                      >
                        {backup.filename}
                      </p>

                      <p className="
                        text-xs
                        text-gray-400
                        mt-1
                      ">
                        {formatDate(
                          backup.created_at
                        )}

                        {" • "}

                        {formatFileSize(
                          backup.size
                        )}
                      </p>

                    </div>

                  </div>

                  {/* DOWNLOAD */}

                  <button
                    type="button"
                    onClick={() =>
                      downloadBackup(
                        backup.filename
                      )
                    }
                    disabled={
                      downloadingBackup !== null
                    }
                    className="
                      inline-flex
                      items-center
                      gap-2
                      px-3
                      py-2
                      border
                      border-gray-200
                      rounded-lg
                      text-sm
                      font-medium
                      text-gray-600
                      hover:bg-indigo-50
                      hover:text-indigo-700
                      hover:border-indigo-200
                      disabled:opacity-50
                      disabled:cursor-not-allowed
                      transition
                      shrink-0
                    "
                  >

                    {isDownloading ? (
                      <Loader2
                        size={15}
                        className="animate-spin"
                      />
                    ) : (
                      <Download size={15} />
                    )}

                    {isDownloading
                      ? "Downloading..."
                      : "Download"}

                  </button>

                </div>
              );
            })}

          </div>

        )}

      </div>

    </div>
  );
}