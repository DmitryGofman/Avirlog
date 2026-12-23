import SwiftUI

// Xcode wants an app to run UI tests from; the tests open AvirLog itself.
@main struct Host: App { var body: some Scene { WindowGroup { Text("AvirLog screenshots") } } }
