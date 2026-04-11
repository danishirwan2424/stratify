import { Trash2 } from "lucide-react";

type DeletedItem = {
  id: string;
  name: string;
  deletedAt: string;
};

export default function TrashView() {
  // Later this will come from API / database
  const deletedItems: DeletedItem[] = [];

  return (
    <div className="h-full w-full flex flex-col">
      <h2 className="text-xl font-semibold mb-4">Trash</h2>

      {deletedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-[60vh] text-center text-gray-500">
          <Trash2 size={40} className="mb-3 text-gray-400" />

          <p className="text-lg font-medium text-gray-700">
            Nothing in Trash.
          </p>

          <p className="text-sm mt-2 max-w-md">
            Move objects you don't need anymore to the trash.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {deletedItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3 border rounded-lg bg-white hover:bg-gray-50"
            >
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-gray-500">
                  Deleted on {item.deletedAt}
                </p>
              </div>

              <button className="text-sm text-red-500 hover:underline">
                Restore
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}