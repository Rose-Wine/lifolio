package app.lifolio.journal;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

public final class PrivacyActivity extends Activity {
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        TextView policy=new TextView(this);
        int padding=(int)(28*getResources().getDisplayMetrics().density);
        policy.setPadding(padding,padding,padding,padding);
        policy.setTextSize(17);
        policy.setText("Lifolio · Steps\n\nWith your permission, Lifolio reads daily step totals from Health Connect for your diary and reports. It never writes to Health Connect.\n\nImports start on the date you connect, with up to 28 days of catch-up. Counts are encrypted before syncing to your Lifolio account. Dates and entry types remain visible to the server.\n\nTo stop, open My Day, Steps, then Stop imports. Revoke access in Health Connect settings. Existing entries remain until removed in Lifolio.");
        android.widget.ScrollView scroll=new android.widget.ScrollView(this);
        scroll.addView(policy);
        setContentView(scroll);
    }
}
