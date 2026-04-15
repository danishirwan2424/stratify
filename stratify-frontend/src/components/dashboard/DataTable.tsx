type Props = {
  data: any[];
};

export default function DataTable({ data }: Props) {
  if (!data || data.length === 0) {
    return <div className="text-gray-500">No data available</div>;
  }

  const columns = Object.keys(data[0]);

  return (
    <div className="overflow-auto border rounded-lg">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-100 sticky top-0">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="px-3 py-2 text-left font-semibold border-b"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.slice(0, 100).map((row, i) => (
            <tr key={i} className="hover:bg-gray-50">
              {columns.map((col) => (
                <td key={col} className="px-3 py-2 border-b">
                  {String(row[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="text-xs text-gray-500 p-2">
        Showing first 100 rows
      </div>
    </div>
  );
}