export default function RecentView() {
  return (
    <div>
      <h3 className="text-lg font-semibold mb-4">Recent Projects</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4].map((project) => (
          <div
            key={project}
            className="p-4 border rounded-lg bg-white hover:shadow-md transition"
          >
            <h4 className="font-semibold">Project {project}</h4>
            <p className="text-sm text-gray-500">Last updated: 2 days ago</p>

            <div className="mt-3 h-20 bg-gray-100 flex items-center justify-center text-gray-400 text-sm">
              Preview
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}