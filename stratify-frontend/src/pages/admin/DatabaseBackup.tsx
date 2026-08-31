import {
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  FileArchive,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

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
  const [creatingBackup, setCreatingBackup] = useState(false);

  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");

  const [backupInfo, setBackupInfo] =
    useState<BackupInfo | null>(null);

  const [backups, setBackups] = useState<Backup[]>([]);

  const [loadingInfo, setLoadingInfo] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // ------------------------------------------------
  // FORMAT FILE SIZE
  // ------------------------------------------------

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";

    const units = [
      "Bytes",
      "KB",
      "MB",
      "GB",
      "TB",
    ];

    const index = Math.floor(
      Math.log(bytes) / Math.log(1024)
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
    return new Date(date).toLocaleString(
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
  // ------------------------------------------------

  const fetchBackupInfo = useCallback(async () => {
    try {
      setLoadingInfo(true);

      const response = await fetch(
        "http://localhost:8000/admin/database/backup-info"
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail ||
            "Failed to retrieve backup information."
        );
      }

      setBackupInfo(data);

    } catch (error) {
      console.error(
        "Backup information error:",
        error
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
        "http://localhost:8000/admin/database/backups"
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail ||
            "Failed to retrieve backup history."
        );
      }

      setBackups(data.backups || []);

    } catch (error) {
      console.error(
        "Backup history error:",
        error
      );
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
    setCreatingBackup(true);
    setBackupMessage("");
    setBackupError("");

    try {
      const response = await fetch(
        "http://localhost:8000/admin/database/backup",
        {
          method: "POST",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail ||
            "Database backup failed."
        );
      }

      setBackupMessage(
        `Backup created successfully: ${data.filename}`
      );

      // Refresh information and history
      await Promise.all([
        fetchBackupInfo(),
        fetchBackupHistory(),
      ]);

    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : "Database backup failed."
      );
    } finally {
      setCreatingBackup(false);
    }
  };

  // ------------------------------------------------
  // DOWNLOAD BACKUP
  // ------------------------------------------------

  const downloadBackup = (filename: string) => {
    const url =
      `http://localhost:8000/admin/database/backups/` +
      `${encodeURIComponent(filename)}/download`;

    window.open(url, "_blank");
  };

  return (
    <div className="p-6 space-y-6">

      {/* PAGE HEADER */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">
          Database Backup
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Manage database backups and recovery for
          the Stratify system.
        </p>
      </div>

      {/* DATABASE STATUS */}
      <div className="bg-white border rounded-xl p-5">

        <div className="flex items-center justify-between">

          <div className="flex items-center gap-3">

            <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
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

          <div className="flex items-center gap-2">

            <span className="w-2.5 h-2.5 rounded-full bg-green-500"></span>

            <span className="text-sm font-medium text-green-600">
              Connected
            </span>

          </div>

        </div>

      </div>

      {/* CREATE BACKUP */}
      <div className="bg-white border rounded-xl p-6">

        <div className="flex items-start gap-4">

          <div className="w-11 h-11 rounded-lg bg-blue-100 flex items-center justify-center">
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
              onClick={createBackup}
              disabled={creatingBackup}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5
                bg-indigo-600 text-white rounded-lg text-sm font-medium
                hover:bg-indigo-700 disabled:opacity-50
                disabled:cursor-not-allowed transition-all"
            >

              <Download size={16} />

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

      {/* BACKUP INFORMATION */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* LAST BACKUP */}
        <div className="bg-white border rounded-xl p-5">

          <div className="flex items-center gap-3 mb-3">

            <RefreshCw
              size={18}
              className="text-gray-500"
            />

            <span className="text-sm font-medium text-gray-600">
              Last Backup
            </span>

          </div>

          {loadingInfo ? (
            <p className="text-sm text-gray-400">
              Loading...
            </p>
          ) : backupInfo?.last_backup ? (

            <>
              <p className="text-lg font-semibold text-gray-800">
                {formatDate(
                  backupInfo.last_backup.created_at
                )}
              </p>

              <p className="text-xs text-gray-400 mt-1 truncate">
                {backupInfo.last_backup.filename}
              </p>
            </>

          ) : (

            <>
              <p className="text-lg font-semibold text-gray-800">
                No backup yet
              </p>

              <p className="text-xs text-gray-400 mt-1">
                Waiting for first backup
              </p>
            </>

          )}

        </div>

        {/* DATABASE SIZE */}
        <div className="bg-white border rounded-xl p-5">

          <div className="flex items-center gap-3 mb-3">

            <HardDrive
              size={18}
              className="text-gray-500"
            />

            <span className="text-sm font-medium text-gray-600">
              Database Size
            </span>

          </div>

          {loadingInfo ? (

            <p className="text-sm text-gray-400">
              Loading...
            </p>

          ) : (

            <>
              <p className="text-lg font-semibold text-gray-800">
                {backupInfo
                  ? formatFileSize(
                      backupInfo.database_size
                    )
                  : "—"}
              </p>

              <p className="text-xs text-gray-400 mt-1">
                PostgreSQL database
              </p>
            </>

          )}

        </div>

        {/* BACKUP PROTECTION */}
        <div className="bg-white border rounded-xl p-5">

          <div className="flex items-center gap-3 mb-3">

            <ShieldCheck
              size={18}
              className="text-gray-500"
            />

            <span className="text-sm font-medium text-gray-600">
              Backup Protection
            </span>

          </div>

          <p className="text-lg font-semibold text-gray-800">
            SuperAdmin Only
          </p>

          <p className="text-xs text-gray-400 mt-1">
            Restricted system-level operation
          </p>

        </div>

      </div>

      {/* BACKUP HISTORY */}
      <div className="bg-white border rounded-xl">

        <div className="p-5 border-b flex items-center justify-between">

          <div>

            <h2 className="font-semibold text-gray-800">
              Backup History
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Previously created database backups.
            </p>

          </div>

          <div className="text-sm text-gray-500">
            {backupInfo?.backup_count ?? 0} backup
            {backupInfo?.backup_count === 1
              ? ""
              : "s"}
          </div>

        </div>

        {loadingHistory ? (

          <div className="p-10 text-center">

            <p className="text-sm text-gray-400">
              Loading backup history...
            </p>

          </div>

        ) : backups.length === 0 ? (

          <div className="p-10 text-center">

            <Database
              size={32}
              className="mx-auto text-gray-300"
            />

            <p className="mt-3 text-sm font-medium text-gray-500">
              No backups available
            </p>

            <p className="text-xs text-gray-400 mt-1">
              Created backups will appear here.
            </p>

          </div>

        ) : (

          <div className="divide-y">

            {backups.map((backup) => (

              <div
                key={backup.filename}
                className="p-5 flex items-center justify-between hover:bg-gray-50 transition"
              >

                <div className="flex items-center gap-4">

                  <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
                    <FileArchive
                      size={18}
                      className="text-gray-600"
                    />
                  </div>

                  <div>

                    <p className="text-sm font-medium text-gray-800">
                      {backup.filename}
                    </p>

                    <p className="text-xs text-gray-400 mt-1">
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

                <button
                  onClick={() =>
                    downloadBackup(
                      backup.filename
                    )
                  }
                  className="inline-flex items-center gap-2 px-3 py-2
                    border border-gray-200 rounded-lg
                    text-sm font-medium text-gray-600
                    hover:bg-indigo-50 hover:text-indigo-700
                    hover:border-indigo-200 transition"
                >
                  <Download size={15} />
                  Download
                </button>

              </div>

            ))}

          </div>

        )}

      </div>

    </div>
  );
}