export default function PersonalView() {
  return (
    <div>
      <h3 className="text-lg font-semibold mb-4">Personal Projects</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2].map((project) => (
          <div
            key={project}
            className="p-4 border rounded-lg bg-white hover:shadow-md transition"
          >
            <h4 className="font-semibold">My Project {project}</h4>
            <p className="text-sm text-gray-500">Private workspace</p>
          </div>
        ))}
      </div>
    </div>
   );
}