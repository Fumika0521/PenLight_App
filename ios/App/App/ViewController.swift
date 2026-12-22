import UIKit
import Capacitor

class ViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let bridge = bridge else { return }
        let plugin = BackgroundRemovalPlugin()
        let bridgeObj = bridge as AnyObject
        let sel = NSSelectorFromString("registerPluginInstance:")
        if bridgeObj.responds(to: sel) {
            bridgeObj.perform(sel, with: plugin)
        }
    }
}
