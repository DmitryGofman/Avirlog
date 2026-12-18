/** @type {import('@bacons/apple-targets').Config} */
module.exports = {
  type: "watch",
  name: "AvirLogWatch",
  // Shown under the icon on the watch.
  displayName: "AvirLog",
  icon: "../../assets/images/prism-icon.png",
  deploymentTarget: "10.0",
  frameworks: ["SwiftUI", "WatchConnectivity", "UserNotifications"],
};
