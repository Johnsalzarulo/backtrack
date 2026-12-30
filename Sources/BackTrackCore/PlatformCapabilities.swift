import Foundation

package enum PlatformCapabilities {
    case full
    case performOnly

    // The red/green audience buttons only exist on the Mac rig.
    package var hasAudienceButtons: Bool { self == .full }
}
