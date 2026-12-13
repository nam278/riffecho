package com.riffecho.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Bind the loopback origin before the bridge loads server.url.
        LocalServer.start(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
