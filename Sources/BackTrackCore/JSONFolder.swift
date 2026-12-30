import Foundation

// Shared by every content loader (songs, countdowns, interstitials,
// audience interactives, setlists): decode each .json file in a folder,
// in filename order, and turn it into a runtime value. A bad file
// becomes an issue line for the HUD instead of stopping the load.
enum JSONFolder {
    static func load<Raw: Decodable, Item>(
        _ dir: URL,
        compile: (Raw, URL) throws -> Item
    ) -> (items: [Item], issues: [String]) {
        let fm = FileManager.default
        // A folder that doesn't exist yet is not an error, just no content.
        guard fm.fileExists(atPath: dir.path) else { return ([], []) }

        let files: [URL]
        do {
            files = try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)
                .filter { $0.pathExtension.lowercased() == "json" }
                .sorted { $0.lastPathComponent < $1.lastPathComponent }
        } catch {
            return ([], ["failed to read \(dir.lastPathComponent) directory: \(error.localizedDescription)"])
        }

        var items: [Item] = []
        var issues: [String] = []
        for url in files {
            do {
                let raw = try JSONDecoder().decode(Raw.self, from: Data(contentsOf: url))
                items.append(try compile(raw, url))
            } catch let error as ContentError {
                issues.append("\(url.lastPathComponent): \(error.description)")
            } catch {
                issues.append("\(url.lastPathComponent): \(error.localizedDescription)")
            }
        }
        return (items, issues)
    }
}

// An authoring mistake in a content file, worded for the HUD.
package struct ContentError: Error, CustomStringConvertible {
    package let description: String
    package init(_ description: String) { self.description = description }
}
