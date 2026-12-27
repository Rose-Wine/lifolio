package app.lifolio.journal;

import android.health.connect.*;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import java.time.*;
import java.util.List;
import org.json.JSONObject;

final class HealthSteps {
    static final String PERMISSION="android.permission.health.READ_STEPS";
    static void query(MainActivity activity,String token,LocalDate start){
        String failed="Could not read Health Connect. Check step access and try again.";
        HealthConnectManager manager=activity.getSystemService(HealthConnectManager.class);
        if(manager==null){activity.send(token,null,"Health Connect is unavailable on this phone.");return;}
        LocalTimeRangeFilter dates=new LocalTimeRangeFilter.Builder()
            .setStartTime(start.atStartOfDay())
            .setEndTime(LocalDate.now().plusDays(1).atStartOfDay()).build();
        AggregateRecordsRequest<Long> request=new AggregateRecordsRequest.Builder<Long>(dates)
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
        try{
            manager.aggregateGroupByPeriod(request,Period.ofDays(1),activity.getMainExecutor(),
                new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<Long>>,HealthConnectException>(){
                    @Override public void onResult(List<AggregateRecordsGroupedByPeriodResponse<Long>> days){
                        JSONObject totals=new JSONObject();
                        try{
                            for(AggregateRecordsGroupedByPeriodResponse<Long> day:days){
                                Long count=day.get(StepsRecord.STEPS_COUNT_TOTAL);
                                if(count!=null)totals.put(day.getStartTime().toLocalDate().toString(),count);
                            }
                            activity.send(token,totals,null);
                        }catch(org.json.JSONException e){activity.send(token,null,failed);}
                    }
                    @Override public void onError(HealthConnectException error){activity.send(token,null,failed);}
                });
        }catch(RuntimeException error){activity.send(token,null,failed);}
    }
}
